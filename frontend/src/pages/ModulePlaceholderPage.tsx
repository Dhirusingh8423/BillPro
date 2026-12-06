import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';
import { Button, EmptyState } from '@/components/ui';

export function ModulePlaceholderPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            {title}
          </h1>
          <p className="text-sm text-bp-text-secondary">{description}</p>
        </div>
        <Button
          variant="outline"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => navigate('/')}
        >
          Back to Overview
        </Button>
      </div>

      <EmptyState
        icon={<Layers className="h-6 w-6" />}
        title={`${title} module scheduled`}
        description="Navigation and tenant routing are active. Full CRUD and ledger workflows for this module will be implemented in its dedicated phase."
        actionLabel="Return to Dashboard"
        onAction={() => navigate('/')}
      />
    </div>
  );
}
