import { WindowBar, useWindowBar } from "../layout/WindowBar.tsx";
import { useEffect, useState } from "react";
import { postJson, serverPort, serverPortBusy } from "../api/client.ts";
import { useServerEvents } from "../api/useServerEvents.ts";
import { EngineUpdateNotice } from "../layout/EngineUpdateNotice.tsx";
import { EnvNotice } from "../layout/EnvNotice.tsx";
import { ServerNotice } from "../layout/ServerNotice.tsx";
import { ProviderNotice } from "../settings/ProviderNotice.tsx";
import { Sidebar } from "../layout/Sidebar.tsx";
import { contentId, SkipLink } from "../layout/SkipLink.tsx";
import { UpdateNotice } from "../layout/UpdateNotice.tsx";
import { useOverview } from "../layout/useOverview.ts";
import { VaultIssuesNotice } from "../layout/VaultIssuesNotice.tsx";
import { Backdrop } from "../appearance/Backdrop.tsx";
import { useFloatingCards } from "../appearance/backdrop.ts";
import { useGlass } from "../appearance/glass.ts";
import { BoardScreen } from "../board/BoardScreen.tsx";
import { SearchDialog } from "../search/SearchDialog.tsx";
import { ReviewScreen } from "../review/ReviewScreen.tsx";
import { SettingsScreen } from "../settings/SettingsScreen.tsx";
import { LessonScreen } from "../lesson/LessonScreen.tsx";
import { StudyScreen } from "../study/StudyScreen.tsx";
import { TrailScreen } from "../trail/TrailScreen.tsx";
import { TutorScreen } from "../tutor/TutorScreen.tsx";
import { TodayScreen } from "../today/TodayScreen.tsx";
import styles from "./App.module.css";
import { useRoute } from "./useRoute.ts";

export function App() {
  const route = useRoute();
  const integrated = useWindowBar();
  const { connected, stalled } = useServerEvents();
  const overview = useOverview().data;
  const [searching, setSearching] = useState(false);
  const floating = useFloatingCards() && route.screen === "today";
  const panelGlass = useGlass(floating ? null : "panel");

  useEffect(() => {
    const ensure = () => {
      if (document.visibilityState === "visible") postJson("/api/today/ensure", {}).catch(() => {});
    };
    ensure();
    document.addEventListener("visibilitychange", ensure);
    return () => document.removeEventListener("visibilitychange", ensure);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setSearching(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className={route.screen === "review" ? `${styles.app} ${styles.focus}` : styles.app} data-window-bar={integrated ? route.screen : undefined}>
      <Backdrop />
      <SkipLink />
      {integrated ? <WindowBar /> : null}
      {/* A revisão ocupa a janela inteira: Esc ou Sair voltam para Hoje. */}
      {route.screen === "review" ? null : <Sidebar connected={connected} onSearch={() => setSearching(true)} />}
      <main id={contentId} tabIndex={-1} className={styles.main}>
        {stalled || serverPortBusy() ? <ServerNotice port={serverPort()} desktop={location.protocol === "app:"} /> : null}
        {overview ? <VaultIssuesNotice issues={overview.issues} /> : null}
        {overview ? <EnvNotice tutor={overview.tutor} /> : null}
        {route.screen !== "tutor" && route.screen !== "study" && route.screen !== "settings" ? <ProviderNotice /> : null}
        {route.screen === "study" ? (
          <StudyScreen key={`${route.courseId}|${route.lesson ?? ""}`} courseId={route.courseId} lesson={route.lesson} />
        ) : (
          <div ref={panelGlass} className={floating ? `${styles.panel} ${styles.floating}` : styles.panel}>
            <div className={floating ? styles.content : `${styles.content} scroll-fade`}>
              {route.screen === "today" ? <TodayScreen floating={floating} /> : null}
              {route.screen === "lesson" ? (
                <LessonScreen
                  key={`${route.courseId}/${route.lessonId}`}
                  courseId={route.courseId}
                  lessonId={route.lessonId}
                  fromToday={route.from === "today"}
                />
              ) : null}
              {route.screen === "review" ? (
                <ReviewScreen key={`${route.courseId}/${route.lessonId}`} courseId={route.courseId} lessonId={route.lessonId} />
              ) : null}
              {route.screen === "tutor" ? <TutorScreen
                  key={route.saved ?? ""}
                  ask={route.ask}
                  draft={route.draft}
                  saved={route.saved}
                /> : null}
              {route.screen === "trail" ? <TrailScreen key={route.courseId} courseId={route.courseId} /> : null}
              {route.screen === "board" ? <BoardScreen /> : null}
              {route.screen === "settings" ? <SettingsScreen provider={route.provider} /> : null}
            </div>
          </div>
        )}
      </main>
      {searching ? <SearchDialog overview={overview} onClose={() => setSearching(false)} /> : null}
      <div className={styles.popups}>
        <UpdateNotice />
        <EngineUpdateNotice />
      </div>
    </div>
  );
}
