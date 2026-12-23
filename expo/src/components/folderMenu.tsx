import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Alert } from 'react-native';
import { renameFolder } from '@/lib/live';

/** Keuzes als je een map ingedrukt houdt (Live, Films en Series). */
export const FOLDER_MENU: { value: string; label: string; destructive?: boolean; icon: ReactNode }[] = [
  { value: 'rename', label: 'Naam wijzigen', icon: <Ionicons name="pencil-outline" size={16} color="#fff" /> },
  { value: 'move', label: 'Verplaatsen', icon: <Ionicons name="swap-vertical-outline" size={16} color="#fff" /> },
  { value: 'hide', label: 'Verbergen', icon: <Ionicons name="eye-off-outline" size={16} color="#fff" /> },
  { value: 'reset', label: 'Map herstellen', destructive: true, icon: <Ionicons name="refresh-outline" size={16} color="#FF6B5E" /> },
];

/** Nieuwe naam vragen; leeg laten of de oude naam invullen geeft de naam uit de playlist terug. */
export function askFolderName(folder: { key: string; name: string; original: string }) {
  Alert.prompt('Naam wijzigen', `In de playlist: ${folder.original}`, [
    { text: 'Annuleren', style: 'cancel' },
    { text: 'Bewaar', onPress: (name?: string) => { const n = (name ?? '').trim(); renameFolder(folder.key, !n || n === folder.original ? undefined : n); } },
  ], 'plain-text', folder.name, undefined, { userInterfaceStyle: 'dark' });
}
