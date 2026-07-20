import { Moon, Sun } from "lucide-react";
import { Button } from "@/ui/components/ui/button";
import { useTheme } from "@/ui/hooks/useTheme";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <Button
      variant="outline"
      size="icon-sm"
      onClick={toggle}
      aria-label={theme === "dark" ? "Светла тема" : "Тъмна тема"}
    >
      {theme === "dark" ? <Sun /> : <Moon />}
    </Button>
  );
}
