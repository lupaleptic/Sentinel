// Home page for the static web preview. The catalog is fixed at build time
// instead of coming from the account database.
import Dashboard from "../components/dashboard";
import { RuntimeProvider } from "../components/runtime-provider";
import { STATIC_CATALOG } from "../lib/static-catalog";

export default function Home() {
  return <RuntimeProvider initial={STATIC_CATALOG}><Dashboard accountName={null} /></RuntimeProvider>;
}
