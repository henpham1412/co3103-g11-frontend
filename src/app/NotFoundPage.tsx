import { Button, Result } from "antd";
import { useHref, useLinkClickHandler } from "react-router-dom";

export default function NotFoundPage() {
  const home = useHref("/");
  const navigateHome = useLinkClickHandler<HTMLElement>("/");

  return (
    <Result
      status="404"
      title={<h1 style={{ margin: 0, font: "inherit" }}>404 — Page not found</h1>}
      subTitle="Sorry, the page you visited does not exist."
      extra={<Button type="primary" href={home} onClick={navigateHome}>Back Home</Button>}
    />
  );
}
