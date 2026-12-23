import { Stack } from 'expo-router';
import { TabEnter } from '@/components/TabEnter';
import { Theme } from '@/components/theme';

/** Eigen navigatie binnen Live, zodat de tabbalk in elke map zichtbaar blijft. */
export default function LiveLayout() {
  return <TabEnter tab="live"><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Theme.background } }} /></TabEnter>;
}
