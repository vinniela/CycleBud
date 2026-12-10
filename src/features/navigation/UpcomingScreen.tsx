import { ScrollView, Text } from 'react-native'
import { Action, Card, textStyles as t } from '../ui/Controls'
export function UpcomingScreen({ area, onHome }: { area: 'community' | 'market'; onHome: () => void }) {
  const community = area === 'community'
  return <ScrollView contentContainerStyle={t.page}><Text style={t.eyebrow}>MVP WORK IN PROGRESS</Text>
    <Text style={t.title}>{community ? 'Community' : 'Market'}</Text><Card>
      <Text style={t.heading}>{community ? 'Built around real rides.' : 'Trusted cycling essentials.'}</Text>
      <Text style={t.body}>{community ? 'Ride sharing, following and conversations are the next Community work. Privacy, reporting and blocking will be tested before sharing is enabled.'
        : 'The verified catalogue, bike-aware fit guidance and order flow are part of the planned Marketplace work.'}</Text>
      <Text style={t.body}>This area is not available in this build. Your existing ride, county and Garage features remain available.</Text>
      <Action title="Back to Home" onPress={onHome} /></Card>
  </ScrollView>
}

