import { connectHardcover, disconnectHardcover, useHardcoverConnected } from '@/search/hardcover-auth'
import { cardStyles, Section, TransferPage, useTransferTask } from '@/transfer/TransferPage'
import { Button } from '@/ui/Button'

/** The optional Hardcover connection, only for the ratings of its community. */
export default function HardcoverScreen() {
  const connected = useHardcoverConnected()
  const { busy, report, run, scroll } = useTransferTask<'hardcover'>()

  const connect = () =>
    run('hardcover', async () =>
      (await connectHardcover()) ? 'Hardcover conectado. Verás sus valoraciones en la búsqueda y en las fichas de los libros.' : null,
    )

  const disconnect = () =>
    run('hardcover', async () => {
      await disconnectHardcover()
      return 'Hardcover desconectado.'
    })

  return (
    <TransferPage title="Hardcover" report={report} scroll={scroll}>
      <Section
        body={
          connected
            ? 'Conectado. La búsqueda y las fichas de los libros muestran la valoración de la comunidad de Hardcover.'
            : 'Conecta tu cuenta de Hardcover para ver la valoración de su comunidad en la búsqueda y en las fichas de los libros. Readium no lee tu biblioteca ni cambia nada en tu cuenta.'
        }
        busy={busy === 'hardcover' || connected === null}
      >
        {connected ? (
          <Button label="Desconectar" variant="text" onPress={disconnect} style={cardStyles.alignStart} />
        ) : (
          <Button label="Conectar Hardcover" variant="tonal" icon="star" onPress={connect} />
        )}
      </Section>
    </TransferPage>
  )
}
