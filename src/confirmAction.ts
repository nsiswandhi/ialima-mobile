// Two-button "are you sure" for actions that reach other people and can't be
// undone from the app (broadcasts, verifying or appointing a member).
import { Alert } from 'react-native';

export function confirmAction(title: string, message: string, confirmLabel: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Batal', style: 'cancel' },
    { text: confirmLabel, onPress: onConfirm },
  ]);
}
