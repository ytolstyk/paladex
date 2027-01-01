import { usePlayStore } from '@/state/session'
import { NameField } from './NameField'

/** The name on one casting, in a timer row or a history line. Give it a key per casting, so a recast starts afresh. */
export function TargetField({ spellId, at, target }: { spellId: string; at: number | null; target: string }): React.JSX.Element {
  const setTarget = usePlayStore((s) => s.setTarget)
  return (
    <NameField
      name={target}
      text={target ? `on ${target}` : '+ who got it'}
      title={target ? `On ${target}: press to change` : 'Say who got it'}
      label="Who got it"
      onSave={(typed) => setTarget(spellId, at, typed)}
    />
  )
}
