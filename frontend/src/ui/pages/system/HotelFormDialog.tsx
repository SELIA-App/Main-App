import { useEffect, useState } from "react";
import type { HotelDto, HotelInput } from "@/core/entities/accommodation";
import { Button } from "@/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/ui/dialog";
import { Input } from "@/ui/components/ui/input";
import { Label } from "@/ui/components/ui/label";
import { Textarea } from "@/ui/components/ui/textarea";
import { hotelErrorMessage } from "./hotelErrors";

interface HotelFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotel?: HotelDto | null;
  onSubmit: (data: HotelInput) => Promise<void>;
}

export function HotelFormDialog({
  open,
  onOpenChange,
  hotel,
  onSubmit,
}: HotelFormDialogProps) {
  const isEdit = Boolean(hotel);

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(hotel?.name ?? "");
    setShortName(hotel?.shortName ?? "");
    setAddress(hotel?.address ?? "");
    setError(null);
  }, [open, hotel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Моля, въведете име на хотела.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await onSubmit({
        name: name.trim(),
        shortName: shortName.trim() || null,
        address: address.trim() || null,
      });
      onOpenChange(false);
    } catch (err) {
      setError(hotelErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Редакция на хотел" : "Добавяне на хотел"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Промените са видими във всички състезания, които използват този хотел."
              : "Хотелът влиза в общия справочник и може да бъде добавян към всяко състезание."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="hotel-name">
              Име <span className="text-destructive">*</span>
            </Label>
            <Input
              id="hotel-name"
              placeholder="напр. Хотел „Изгрев“"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="hotel-shortName">Кратко име</Label>
              <span className="text-xs text-muted-foreground">
                Използва се в стегнати списъци и баджове
              </span>
            </div>
            <Input
              id="hotel-shortName"
              placeholder="напр. Изгрев"
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hotel-address">Адрес</Label>
            <Textarea
              id="hotel-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отказ
            </Button>
            <Button type="submit" disabled={loading}>
              {loading
                ? "Запазване..."
                : isEdit
                  ? "Запази промените"
                  : "Създай хотел"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
