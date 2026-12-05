import Dashboard from "../components/dashboard";
import {runtimeCatalog} from "../db/accounts";
import {RuntimeProvider} from "../components/runtime-provider";
import {Brand} from "../components/primitives";
export const dynamic = "force-dynamic";
export default async function Home() {
 let catalog;try{catalog=await runtimeCatalog();}catch{return <main className="auth-page"><Brand/><section className="auth-card"><h1>Sentinel is reconnecting</h1><p>Account and market settings could not load. Please try again.</p><a className="primary-button" href="/">Retry</a></section></main>;}
 return <RuntimeProvider initial={catalog}><Dashboard accountName={catalog.access.name}/></RuntimeProvider>;
}
