import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';

export default function ProfileScreen() {
  return <Screen><ThemedText type="title">Profile</ThemedText><ThemedText themeColor="textSecondary">Your player card is coming next.</ThemedText></Screen>;
}
