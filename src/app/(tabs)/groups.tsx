import { useLocalSearchParams } from 'expo-router'
import { GroupsPage } from '@/library/GroupsPage'

export default function GroupsScreen() {
  const { view } = useLocalSearchParams<{ view?: string }>()
  return <GroupsPage linkedView={view === 'collections' ? 'collections' : 'series'} />
}
