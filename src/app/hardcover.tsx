import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { connectHardcover, disconnectHardcover, useHardcoverStatus } from '@/search/hardcover-auth'
import { cardStyles, Section, TransferPage, useTransferTask } from '@/transfer/TransferPage'
import { Button } from '@/ui/Button'

/** The optional Hardcover connection: community ratings and the progress Readest sends there. */
export default function HardcoverScreen() {
  const router = useRouter()
  const hardcover = useHardcoverStatus()
  const { busy, report, run, scroll } = useTransferTask<'hardcover'>()

  const connectHardcoverAccount = () =>
    run('hardcover', async () =>
      (await connectHardcover())
        ? 'Hardcover conectado. Verás sus valoraciones, y el progreso de lo que leas en Readest u otra app que sincronice con Hardcover.'
        : null,
    )

  const disconnectHardcoverAccount = () =>
    run('hardcover', async () => {
      await disconnectHardcover()
      return 'Hardcover desconectado.'
    })

  return (
    <TransferPage title="Hardcover" report={report} scroll={scroll}>
      <Section
        body={
          !hardcover?.connected
            ? 'Conecta tu cuenta de Hardcover para ver las valoraciones de su comunidad y traer el progreso de lo que lees en Readest u otra app que sincronice con Hardcover. Readium solo lee: nunca cambia nada en tu cuenta.'
            : hardcover.readsProgress
              ? 'Conectado. Las fichas con ISBN muestran su valoración, y los libros que tienes en Leyendo avanzan solos hasta la página que llevas en Hardcover. Nunca retroceden. También puedes elegir qué libros de Readest añadir: aparecen los que lees o has leído en Hardcover y que aún no tienes.'
              : 'Conectado solo para valoraciones. Vuelve a conectar para permitir que Readium lea tu progreso de lectura en Hardcover.'
        }
        busy={busy === 'hardcover' || hardcover === null}
      >
        {hardcover?.connected ? (
          <View style={cardStyles.stack}>
            {hardcover.readsProgress ? (
              <Button label="Elegir libros de Readest" variant="tonal" icon="add" onPress={() => router.push('/hardcover-import')} />
            ) : (
              <Button label="Volver a conectar" variant="tonal" icon="star" onPress={connectHardcoverAccount} />
            )}
            <Button label="Desconectar" variant="text" onPress={disconnectHardcoverAccount} style={cardStyles.alignStart} />
          </View>
        ) : (
          <Button label="Conectar Hardcover" variant="tonal" icon="star" onPress={connectHardcoverAccount} />
        )}
      </Section>
    </TransferPage>
  )
}
