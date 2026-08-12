import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';

export default function SquadScreen() {
  return <Screen><ThemedText type="title">Squad</ThemedText><ThemedText themeColor="textSecondary">Player reliability and positions are coming next.</ThemedText></Screen>;
}
