package io.github.louismuench.openmacro

import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Mass
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Writes openMacro's daily nutrition totals (kcal, protein, fat, carbs) to Health Connect as one
 * NutritionRecord per day (Phase 4.5). Each day has a stable clientRecordId, so writing again updates the
 * record (higher clientRecordVersion) instead of adding a duplicate, and an emptied day can be deleted.
 * Only WRITE_NUTRITION is requested here; reading stays with the Health plugin.
 */
@CapacitorPlugin(name = "HealthNutrition")
class HealthNutritionPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val permission = HealthPermission.getWritePermission(NutritionRecord::class)
    private val contract = PermissionController.createRequestPermissionResultContract()

    private fun client(call: PluginCall): HealthConnectClient? {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect is not available")
            return null
        }
        return HealthConnectClient.getOrCreate(context)
    }

    private fun PluginCall.run(block: suspend PluginCall.() -> Unit) {
        val call = this
        scope.launch {
            try {
                call.block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.e("HealthNutrition", "call failed", e)
                call.reject(e.message ?: e.toString())
            }
        }
    }

    @PluginMethod
    fun hasWritePermission(call: PluginCall) = call.run {
        val c = client(this) ?: return@run
        val granted = c.permissionController.getGrantedPermissions().contains(permission)
        resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun requestWritePermission(call: PluginCall) = call.run {
        val c = client(this) ?: return@run
        if (c.permissionController.getGrantedPermissions().contains(permission)) {
            resolve(JSObject().put("granted", true))
            return@run
        }
        startActivityForResult(this, contract.createIntent(context, setOf(permission)), "onPermissionResult")
    }

    @ActivityCallback
    private fun onPermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        call.run {
            val c = client(this) ?: return@run
            resolve(JSObject().put("granted", c.permissionController.getGrantedPermissions().contains(permission)))
        }
    }

    /** days: [{ date: "YYYY-MM-DD", kcal, protein, fat, carbs, version }] — upserts one record per local day. */
    @PluginMethod
    fun writeDays(call: PluginCall) = call.run {
        val c = client(this) ?: return@run
        val days = getArray("days") ?: throw IllegalArgumentException("days missing")
        val zone = ZoneId.systemDefault()
        val records = (0 until days.length()).map { i ->
            val d = days.getJSONObject(i)
            val date = LocalDate.parse(d.getString("date"))
            val start = date.atStartOfDay(zone)
            val end = date.plusDays(1).atStartOfDay(zone).minusSeconds(1)
            NutritionRecord(
                startTime = start.toInstant(),
                startZoneOffset = start.offset,
                endTime = end.toInstant(),
                endZoneOffset = end.offset,
                metadata = Metadata.manualEntry(clientRecordId = recordId(d.getString("date")), clientRecordVersion = d.getLong("version")),
                energy = Energy.kilocalories(d.getDouble("kcal")),
                protein = Mass.grams(d.getDouble("protein")),
                totalFat = Mass.grams(d.getDouble("fat")),
                totalCarbohydrate = Mass.grams(d.getDouble("carbs")),
                name = "openMacro daily total",
            )
        }
        if (records.isNotEmpty()) c.insertRecords(records)
        resolve(JSObject().put("written", records.size))
    }

    /** dates: ["YYYY-MM-DD"] — removes the daily records openMacro wrote for these days. */
    @PluginMethod
    fun deleteDays(call: PluginCall) = call.run {
        val c = client(this) ?: return@run
        val dates = getArray("dates") ?: throw IllegalArgumentException("dates missing")
        val ids = (0 until dates.length()).map { recordId(dates.getString(it)) }
        if (ids.isNotEmpty()) c.deleteRecords(NutritionRecord::class, recordIdsList = emptyList(), clientRecordIdsList = ids)
        resolve(JSObject().put("deleted", ids.size))
    }

    private fun recordId(date: String) = "openmacro-day-$date"

    override fun handleOnDestroy() {
        scope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
        super.handleOnDestroy()
    }
}
