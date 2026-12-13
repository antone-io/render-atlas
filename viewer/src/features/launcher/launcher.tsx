"use client";

import { Server } from "lucide-react";
import { useEffect, useState, type FC } from "react";
import type { LauncherInfo } from "@core/server/launcher-types";

import { PageContainer } from "@/components/layout/page-container";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";

import { LauncherContent } from "./components/launcher-content";
import { fetchLauncherInfo } from "./libs/api";

type Load = { status: "loading" } | { status: "missing" } | { status: "ready"; info: LauncherInfo };

/** Page du lanceur (`render-atlas ui`) : options, lancement et suivi d'une capture. */
export const Launcher: FC = () => {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  useEffect(() => {
    void fetchLauncherInfo().then((info) =>
      setLoad(info ? { status: "ready", info } : { status: "missing" }),
    );
  }, []);
  return (
    <PageContainer>
      {load.status === "loading" && (
        <EmptyState icon={<Spinner />} title="Loading launcher…" size="lg" />
      )}
      {load.status === "missing" && (
        <EmptyState
          icon={<Server />}
          title="The launcher needs its server."
          description={
            <>
              Start it with <code className="font-mono text-fg-dim">render-atlas ui</code>, then
              open the address it prints.
            </>
          }
          size="lg"
        />
      )}
      {load.status === "ready" && <LauncherContent info={load.info} />}
    </PageContainer>
  );
};
