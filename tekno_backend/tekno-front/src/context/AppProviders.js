import { AuthProvider } from "./AuthContext";
import { PipelineProvider } from "./PipelineContext";
import { QodProvider } from "./QodContext";
import { ScenarioProvider } from "./ScenarioContext";
import { StreamProvider } from "./StreamContext";
import { StreamSourceProvider } from "./StreamSourceContext";
import { TraceProvider } from "./TraceContext";

/**
 * Saglayici sirasi bagimliliklari yansitir:
 * Scenario (api) → Trace (kayit) → Auth (flowId) → StreamSource (yayin adresi)
 * → Qod (olcum adresi okur) → Stream (kayit adresi okur) → Pipeline (capture).
 */
export function AppProviders({ children }) {
  return (
    <ScenarioProvider>
      <TraceProvider>
        <AuthProvider>
          <StreamSourceProvider>
            <QodProvider>
              <StreamProvider>
                <PipelineProvider>{children}</PipelineProvider>
              </StreamProvider>
            </QodProvider>
          </StreamSourceProvider>
        </AuthProvider>
      </TraceProvider>
    </ScenarioProvider>
  );
}
