import { getChatGPTUser } from "./chatgpt-auth";
import Workbench from "./workbench";
export const dynamic = "force-dynamic";
export default async function Home() {
  const user = await getChatGPTUser();
  return <Workbench signedIn={Boolean(user)} initialTime={Date.now()} />;
}
