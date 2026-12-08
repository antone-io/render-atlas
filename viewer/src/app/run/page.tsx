import { Launcher } from "@/features/launcher/launcher";

// Exportée en run/index.html : le serveur `render-atlas ui` la sert sur `/`.
export default function Page() {
  return <Launcher />;
}
