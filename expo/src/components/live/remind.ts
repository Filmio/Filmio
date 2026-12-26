import { Alert, Linking } from 'react-native';
import { DEVICE } from '@/lib/pad';
import { toggleReminder } from '@/lib/reminders';

/** Herinnering aan of uit, met uitleg als dat niet lukt. */
export async function remind(...args: Parameters<typeof toggleReminder>) {
  const result = await toggleReminder(...args);
  if (result === 'denied') {
    Alert.alert('Meldingen staan uit', `Sta meldingen toe in de instellingen van je ${DEVICE} om een herinnering te krijgen.`, [
      { text: 'Annuleren', style: 'cancel' }, { text: 'Instellingen', onPress: () => { Linking.openSettings().catch(() => {}); } },
    ]);
  } else if (result === 'disabled') Alert.alert('Herinneringen staan uit', 'Zet ze aan bij Instellingen → Notifications.');
  else if (result === 'failed') Alert.alert('Herinnering niet gelukt', 'Probeer het nog een keer.');
  return result;
}
