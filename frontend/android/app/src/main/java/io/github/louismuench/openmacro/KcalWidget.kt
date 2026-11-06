package io.github.louismuench.openmacro

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.LocalDate

private const val PREFS = "openmacro_widget"

/**
 * Home-screen widget "kcal left": today's eaten calories against the target, plus protein. The app writes a
 * small snapshot (WidgetBridgePlugin) whenever the day changes; the widget only renders it. A snapshot from an
 * earlier day shows the target with nothing eaten yet. Tapping opens the food search for today.
 */
class KcalWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) manager.updateAppWidget(id, render(context))
    }

    companion object {
        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, KcalWidgetProvider::class.java))
            for (id in ids) manager.updateAppWidget(id, render(context))
        }

        private fun render(context: Context): RemoteViews {
            val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val today = LocalDate.now().toString()
            val sameDay = p.getString("date", "") == today
            val target = p.getInt("target", 0)
            val eaten = if (sameDay) p.getInt("eaten", 0) else 0
            val protein = if (sameDay) p.getInt("protein", 0) else 0
            val proteinTarget = p.getInt("proteinTarget", 0)
            val left = target - eaten
            val views = RemoteViews(context.packageName, R.layout.widget_kcal)
            views.setTextViewText(R.id.widget_value, if (target > 0) "%,d".format(kotlin.math.abs(left)) else "–")
            views.setTextViewText(
                R.id.widget_label,
                if (left >= 0) p.getString("labelLeft", "kcal left") else p.getString("labelOver", "kcal over"),
            )
            val unit = p.getString("unit", "kcal")
            views.setTextViewText(R.id.widget_sub, "%,d / %,d %s · %d / %d g P".format(eaten, target, unit, protein, proteinTarget))
            views.setProgressBar(R.id.widget_progress, 100, if (target > 0) (eaten * 100 / target).coerceIn(0, 100) else 0, false)
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("openmacro://log/search")).setPackage(context.packageName)
            views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            return views
        }
    }
}

/** JS side writes the snapshot here (store/widget.ts). */
@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridgePlugin : Plugin() {
    @PluginMethod
    fun update(call: PluginCall) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("date", call.getString("date") ?: "")
            .putInt("eaten", call.getInt("eaten") ?: 0)
            .putInt("target", call.getInt("target") ?: 0)
            .putInt("protein", call.getInt("protein") ?: 0)
            .putInt("proteinTarget", call.getInt("proteinTarget") ?: 0)
            .putString("unit", call.getString("unit") ?: "kcal")
            .putString("labelLeft", call.getString("labelLeft") ?: "kcal left")
            .putString("labelOver", call.getString("labelOver") ?: "kcal over")
            .apply()
        KcalWidgetProvider.updateAll(context)
        call.resolve(JSObject())
    }
}
