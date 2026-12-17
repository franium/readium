import { FieldDialog } from './FieldDialog'

type Props = {
  title: string
  supporting?: string
  initial: number | null
  /** Returns an error message for an invalid value, or null when it can be saved. */
  validate: (value: number) => string | null
  onSubmit: (value: number) => void
  onDismiss: () => void
  /** Optional action on the left, such as clearing the value. */
  secondary?: { label: string; onPress: () => void }
}

/** A dialog that asks for a whole number. Mount it only while it is open. */
export function NumberDialog({ initial, validate, onSubmit, ...rest }: Props) {
  return (
    <FieldDialog
      {...rest}
      initial={initial === null ? '' : String(initial)}
      sanitize={(text) => text.replace(/[^\d]/g, '')}
      validate={(text) => (text === '' ? 'Escribe un número entero.' : validate(Number(text)))}
      onSubmit={(text) => onSubmit(Number(text))}
      input={{ keyboardType: 'number-pad', maxLength: 6 }}
    />
  )
}
