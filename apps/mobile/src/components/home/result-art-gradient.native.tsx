import { View } from 'react-native';

export function ResultArtGradient() {
  return <View pointerEvents="none" style={{ position: 'absolute', inset: 0,
    backgroundColor: 'rgba(0,0,0,.18)', experimental_backgroundImage: 'linear-gradient(180deg, rgba(8,18,14,.12), rgba(8,18,14,.6))' }} />;
}
