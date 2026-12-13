import { ErrorBoundary } from '@/components/error-boundary';
import GamePage from '@/pages/game';

function App() {
  return (
    <ErrorBoundary>
      <GamePage />
    </ErrorBoundary>
  );
}

export default App;
