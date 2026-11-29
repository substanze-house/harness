import { uiText as ui } from "@/lib/ui-locale";
import { useSettings } from "@/stores/settings";
import { LayoutTemplate } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** El usuario decide cómo se ve el chat: densidad y ancho de lectura. */
export function ChatAppearanceCard() {
  const { chatDensity, chatWidth, setChatDensity, setChatWidth } = useSettings();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutTemplate className="h-4 w-4 text-brand-400" /> {ui("Apariencia del chat")}
        </CardTitle>
        <CardDescription>
          {ui("Elige la densidad de los mensajes y el ancho de la columna de lectura. Se aplica al instante.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          {ui("Densidad")}
          <select
            aria-label={ui("Densidad del chat")}
            className="w-full rounded-md border bg-background p-2"
            value={chatDensity}
            onChange={(e) => setChatDensity(e.target.value as typeof chatDensity)}
          >
            <option value="compact">{ui("Compacta")}</option>
            <option value="comfortable">{ui("Cómoda")}</option>
            <option value="spacious">{ui("Amplia")}</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          {ui("Ancho")}
          <select
            aria-label={ui("Ancho del chat")}
            className="w-full rounded-md border bg-background p-2"
            value={chatWidth}
            onChange={(e) => setChatWidth(e.target.value as typeof chatWidth)}
          >
            <option value="narrow">{ui("Estrecho")}</option>
            <option value="standard">{ui("Estándar")}</option>
            <option value="wide">{ui("Amplio")}</option>
            <option value="full">{ui("Completo")}</option>
          </select>
        </label>
      </CardContent>
    </Card>
  );
}
