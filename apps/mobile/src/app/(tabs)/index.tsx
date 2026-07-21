import { FeedScreen } from '@/components/feed/feed-screen';

// FeedProvider now wraps the whole tab navigator (see (tabs)/_layout.tsx),
// not just this screen — lets other tabs (e.g. Create) trigger a targeted
// refresh() after an action, without this screen remounting.
export default function HomeScreen() {
  return <FeedScreen />;
}
