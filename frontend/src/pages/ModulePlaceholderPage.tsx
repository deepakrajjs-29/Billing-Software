import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import type { NavItem } from '../config/navigation';

interface ModulePlaceholderPageProps {
  item: NavItem;
}

export function ModulePlaceholderPage({ item }: ModulePlaceholderPageProps) {
  const Icon = item.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        title={item.label}
        description={item.description}
        badge={<Badge variant="info">{item.plannedPhase}</Badge>}
      />

      <Card>
        <CardHeader
          title={`${item.label} Workspace`}
          description={`Section: ${item.section}`}
        />
        <CardBody>
          <EmptyState
            icon={Icon}
            title={`${item.label} is not implemented yet`}
            description={`This route and layout shell are ready. The database models, backend endpoints, and interactive workflows for ${item.label} will be built in ${item.plannedPhase}.`}
            action={
              item.path !== '/' ? (
                <Link to="/">
                  <Button variant="secondary" size="sm">
                    Back to Dashboard
                  </Button>
                </Link>
              ) : null
            }
          />
        </CardBody>
      </Card>
    </div>
  );
}
