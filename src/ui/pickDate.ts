import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'

type Options = {
  title: string
  value: number
  minimum?: number
  maximum?: number
}

/**
 * Opens the native Material 3 date dialog. Resolves the picked day at local noon (capped at now,
 * so "today" is never in the future), or null when dismissed.
 */
export function pickDate({ title, value, minimum, maximum }: Options): Promise<number | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      mode: 'date',
      design: 'material',
      title,
      value: new Date(value),
      minimumDate: minimum === undefined ? undefined : new Date(minimum),
      maximumDate: maximum === undefined ? undefined : new Date(maximum),
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return resolve(null)
        const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime()
        resolve(Math.min(noon, Date.now()))
      },
    })
  })
}
