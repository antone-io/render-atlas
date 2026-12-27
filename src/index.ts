export { defineConfig } from "./config/define-config.js";
export type {
  AtlasConfig,
  AtlasRoute,
  AuthState,
  CaptureDefaults,
  Persona,
  RoutesContext,
  SampleData,
  ScreenshotSettings,
  SegmentContext,
  SegmentResult,
  Session,
  SessionAdapter,
  SourcesSettings,
  Viewport,
} from "./config/types.js";
export type { PageResult, SkippedRoute, Summary } from "./report/types.js";
export { pageId, type SourcesJson } from "./report/sources-types.js";
export {
  STATE_KEYS,
  type StateKey,
  type StateShot,
  type StatesItem,
  type StatesJson,
  type StatesPage,
  type StatesPageRef,
} from "./report/states-types.js";
export { statusOf, STATUS, type CaptureStatus } from "./report/status.js";

export { nextAppRoutes, scanAppRoutes } from "./adapters/next-app.js";
export { nextIntlRoutes, parsePathnames } from "./adapters/next-intl.js";
export { laravelTinker, runTinker, type TinkerOptions } from "./adapters/laravel-tinker.js";
export { graphqlQuery, type GraphqlOptions } from "./adapters/graphql.js";
export { combineAuth, cookieAuth, localStorageAuth } from "./adapters/auth.js";
export { toSlug } from "./utils/slug.js";

export type { MockContext, MockReply, Mocks } from "./capture/mocks/types.js";
export type { Scenario, ScenarioStep, ScenarioTarget, ScenarioText } from "./capture/scenarios/types.js";
export { defineScenarios, validateScenario } from "./capture/scenarios/registry.js";
export type { ScenarioRecord, ScenarioStepRecord, ScenariosReport } from "./report/scenarios-types.js";
