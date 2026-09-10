import type { ComponentProps } from 'react';

import { ActionButton } from '@/components/ui/action-button';
import { ACCOUNT_ACTION_TONE } from '@/view-models/account-action-tone';

type AccountAction = keyof typeof ACCOUNT_ACTION_TONE;
type AccountActionButtonProps = Omit<ComponentProps<typeof ActionButton>, 'tone'> & {
  action: AccountAction;
};

/** Keeps the account screen's reversible and irreversible actions on their shared tone policy. */
export function AccountActionButton({ action, ...props }: AccountActionButtonProps) {
  return <ActionButton {...props} tone={ACCOUNT_ACTION_TONE[action]} />;
}
