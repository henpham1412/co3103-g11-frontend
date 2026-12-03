import { Alert, Button } from "antd";

export default function ClassLifecycleNotice({ loading, error, retry }: {
  loading: boolean;
  error?: string;
  retry: () => void;
}) {
  if (loading) return <p role="status">Verifying class status…</p>;
  if (!error) return null;
  return (
    <Alert type="warning" showIcon title="Could not verify class status"
      description={error} action={<Button size="small" onClick={retry}>Retry class status</Button>} />
  );
}
