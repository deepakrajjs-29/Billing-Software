import { FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';

export function NotFoundPage() {
  return (
    <div className="py-12">
      <EmptyState
        icon={FileQuestion}
        title="Page not found"
        description="The route you requested does not exist in Billingg."
        action={
          <Link to="/">
            <Button variant="primary" size="sm">
              Return to Dashboard
            </Button>
          </Link>
        }
      />
    </div>
  );
}
