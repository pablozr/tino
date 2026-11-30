import { useServerEvents } from "../api/useServerEvents.ts";
import { EnvNotice } from "../layout/EnvNotice.tsx";
import { Sidebar } from "../layout/Sidebar.tsx";
import { TopBar } from "../layout/TopBar.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { TodayScreen } from "../today/TodayScreen.tsx";
import styles from "./App.module.css";
import { useRoute } from "./useRoute.ts";

// Telas provisórias: as pastas lesson/, tutor/ e board/ trocam estas linhas pelas telas de verdade.
function Provisional({ title }: { title: string }) {
  return <TopBar title={title} />;
}

export function App() {
  const route = useRoute();
  const { connected } = useServerEvents();
  const overview = useOverview().data;

  return (
    <div className={styles.app}>
      <Sidebar connected={connected} />
      <main className={styles.main}>
        {overview ? <EnvNotice tutor={overview.tutor} /> : null}
        {route.screen === "today" ? <TodayScreen /> : null}
        {route.screen === "lesson" ? <Provisional title="Aula" /> : null}
        {route.screen === "tutor" ? <Provisional title="Orientador" /> : null}
        {route.screen === "board" ? <Provisional title="Quadro" /> : null}
      </main>
    </div>
  );
}
