import { Platform, useWindowDimensions } from 'react-native';

/** Draait de app op een iPad? */
export const isPad = Platform.OS === 'ios' && Platform.isPad;
/** Zo heet het toestel in teksten */
export const DEVICE = isPad ? 'iPad' : 'iPhone';
/** Op een iPad staat de tabbalk bovenaan, onder de klok: zoveel lager begint een tabblad daarom */
export const TAB_TOP = isPad ? 56 : 0;

/** Hoeveel plek er is. Naast een andere app is een iPad soms zo smal als een iPhone; dan geldt gewoon die indeling. */
export function useRoom() {
  const { width } = useWindowDimensions();
  return { /** Ruim genoeg voor tekst en knoppen links in beeld */ roomy: isPad && width >= 700, /** Ruim genoeg voor kolommen naast elkaar */ wide: isPad && width >= 1000 };
}
