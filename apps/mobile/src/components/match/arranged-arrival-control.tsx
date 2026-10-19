import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { arrangedArrivalFromClock } from '@campus-ball/shared/arrivals';
import type { RsvpInput } from '@campus-ball/shared/contract';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
export function ArrangedArrivalControl({ kickoffAt, timeZone, disabled, arrangedArrivalAt, onChange }: {
  kickoffAt: string; timeZone: string; disabled: boolean; arrangedArrivalAt?: string | null; onChange(input: RsvpInput): void;
}) {
  const theme=useTheme(); const [open,setOpen]=useState(false); const [clock,setClock]=useState('');
  const eta=arrangedArrivalFromClock(kickoffAt,clock,timeZone);
  if (Date.now()>Date.parse(kickoffAt)-30*60_000) return arrangedArrivalAt ? <ThemedText type="small">In, arriving ~{new Date(arrangedArrivalAt).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone})}</ThemedText> : null;
  if (!open) return <View style={{gap:Spacing.two}}>{arrangedArrivalAt && <ThemedText type="small">In, arriving ~{new Date(arrangedArrivalAt).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone})}</ThemedText>}<ActionButton label="Coming late" tone="secondary" disabled={disabled} onPress={()=>setOpen(true)} /></View>;
  return <View style={{gap:Spacing.two}}>
    <ThemedText type="small">Arrival time, 24-hour HH:MM ({timeZone}). Does not count toward the lock until you arrive.</ThemedText>
    <TextInput accessibilityLabel="Arranged arrival time" placeholder="18:00" value={clock} onChangeText={setClock} editable={!disabled} style={{color:theme.text,borderColor:theme.border,borderWidth:1,padding:12,borderRadius:12}} />
    <ActionButton label={clock ? `In, arriving ~${clock}` : 'Confirm arrival time'} disabled={disabled || !eta} onPress={()=>{if(eta)onChange({rsvp:'in',arrangedArrivalAt:eta});}} />
    {arrangedArrivalAt && <ActionButton label="Arriving on time instead" disabled={disabled} tone="secondary" onPress={()=>onChange({rsvp:'in',arrangedArrivalAt:null})} />}
    <ActionButton label="Never mind" tone="secondary" onPress={()=>setOpen(false)} />
  </View>;
}
