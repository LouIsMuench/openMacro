/**
 * German texts. Key = the English text used in the code (see i18n/index.ts).
 * Keep placeholders like {n} identical; i18n.test.ts checks them.
 */
export const de = {
  // ---- shared
  'Today': 'Heute',
  'Yesterday': 'Gestern',
  'Tomorrow': 'Morgen',
  'Loading…': 'Lädt…',
  'Back': 'Zurück',
  'Close': 'Schließen',
  'Cancel': 'Abbrechen',
  'Save': 'Speichern',
  'Done': 'Fertig',
  'Next': 'Weiter',
  'Skip': 'Überspringen',
  'Undo': 'Rückgängig',
  'Delete': 'Löschen',
  'Edit': 'Bearbeiten',
  'Add': 'Hinzufügen',
  'Later': 'Später',
  '{n} day': '{n} Tag',
  '{n} days': '{n} Tage',

  // ---- tab bar
  'Dashboard': 'Dashboard',
  'Food Log': 'Tagebuch',
  'Log': 'Loggen',
  'Strategy': 'Strategie',
  'More': 'Mehr',

  // ---- More
  'MORE': 'MEHR',
  'Your Data': 'Deine Daten',
  'Settings': 'Einstellungen',
  'Nutrition Data': 'Ernährungsdaten',
  'Review days, mark (in)complete': 'Tage prüfen, als (un)vollständig markieren',
  'Scale Weight': 'Waagengewicht',
  'Add, correct, delete weigh-ins': 'Wiegungen hinzufügen, korrigieren, löschen',
  'Foods & Recipes': 'Lebensmittel & Rezepte',
  'Search, merge duplicates, delete': 'Suchen, Duplikate zusammenführen, löschen',
  'Import Data': 'Daten importieren',
  'TrackerApp .xlsx / .csv': 'TrackerApp .xlsx / .csv',
  'Backup': 'Backup',
  'Export & restore JSON': 'JSON exportieren & wiederherstellen',
  'Health Connect': 'Health Connect',
  'Steps, weight, body fat': 'Schritte, Gewicht, Körperfett',
  'Reminders': 'Erinnerungen',
  'Weigh-in, logging, check-in': 'Wiegen, Loggen, Check-in',
  'Storage & Sync': 'Speicher & Sync',
  'Local or self-hosted server': 'Lokal oder eigener Server',
  'Algorithm': 'Algorithmus',
  'Expenditure parameters': 'Verbrauchsparameter',
  'Device & Data': 'Gerät & Daten',
  'Storage, reset, error log': 'Speicher, Zurücksetzen, Fehlerprotokoll',
  'Language': 'Sprache',
  'Automatic': 'Automatisch',

  // ---- intro
  'Welcome to openMacro': 'Willkommen bei openMacro',
  'Trend weight': 'Trendgewicht',
  'Your scale weight jumps around with water, salt and food. openMacro smooths it into a trend weight – that is the number to watch. Weigh in most mornings.':
    'Dein Waagengewicht schwankt mit Wasser, Salz und Essen. openMacro glättet es zu einem Trendgewicht – auf diese Zahl kommt es an. Wiege dich an den meisten Morgen.',
  'Expenditure': 'Verbrauch',
  'From what you eat and how your trend weight moves, openMacro learns how much energy you really burn. It starts with an estimate and gets more accurate over the first weeks – log your food as completely as you can.':
    'Aus dem, was du isst, und wie sich dein Trendgewicht bewegt, lernt openMacro, wie viel Energie du wirklich verbrauchst. Es startet mit einer Schätzung und wird in den ersten Wochen genauer – logge dein Essen so vollständig wie möglich.',
  'Weekly check-in': 'Wöchentlicher Check-in',
  'Once a week, the check-in turns your current expenditure and goal into new daily targets. No streaks, no red numbers – just data.':
    'Einmal pro Woche macht der Check-in aus deinem aktuellen Verbrauch und deinem Ziel neue Tagesziele. Keine Serien, keine roten Zahlen – nur Daten.',
  'Get started': 'Los geht’s',
  'Card {n} of {total}': 'Karte {n} von {total}',
} as const satisfies Record<string, string>
