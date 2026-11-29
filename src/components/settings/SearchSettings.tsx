import { uiText as ui } from "@/lib/ui-locale";
import { useSettings } from "@/stores/settings";
import { Globe } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Clave del proveedor de búsqueda web (Tavily). Sin clave, WEB_SEARCH no está disponible. */
export function SearchSettings() {
  const { searchApiKey, setSearchApiKey } = useSettings();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-brand-400" /> {ui("Búsqueda web")}
        </CardTitle>
        <CardDescription>
          {ui("Con una clave de Tavily el chat puede usar WEB_SEARCH para buscar en la web. Se ejecuta desde el host, sin CORS.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <label className="block space-y-1 text-sm">
          {ui("Clave de Tavily")}
          <Input
            aria-label={ui("Clave de Tavily")}
            type="password"
            autoComplete="new-password"
            value={searchApiKey}
            onChange={(e) => setSearchApiKey(e.target.value)}
            placeholder="tvly-…"
          />
        </label>
        <p className="text-xs text-muted-foreground">
          {ui("Se guarda en este dispositivo. Si está vacía, el agente no podrá buscar y te pedirá una URL concreta.")}
        </p>
      </CardContent>
    </Card>
  );
}
