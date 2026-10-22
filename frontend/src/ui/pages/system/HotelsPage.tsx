import { useMemo, useState } from "react";
import { Edit2, Hotel, Plus, Search } from "lucide-react";
import {
  useCreateHotel,
  useHotelCatalog,
  useUpdateHotel,
} from "@/application/accommodation";
import type { HotelDto, HotelInput } from "@/core/entities/accommodation";
import { PageHeader } from "@/ui/components/admin/PageHeader";
import { Badge } from "@/ui/components/ui/badge";
import { Button } from "@/ui/components/ui/button";
import { Input } from "@/ui/components/ui/input";
import { Skeleton } from "@/ui/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/ui/components/ui/table";
import { HotelFormDialog } from "./HotelFormDialog";

/**
 * Global hotel catalog — reused across events. Capacity is NOT set here: it is
 * per event (`event_hotels.capacity`), so a hotel's allotment can differ from
 * one edition to the next. The catalog API has no delete; a hotel that is no
 * longer used is simply not added to new events.
 */
export function HotelsPage() {
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingHotel, setEditingHotel] = useState<HotelDto | null>(null);

  const { data: hotels = [], isLoading, isError } = useHotelCatalog();
  const createMutation = useCreateHotel();
  const updateMutation = useUpdateHotel();

  const visibleHotels = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("bg");
    const filtered = needle
      ? hotels.filter((h) =>
          [h.name, h.shortName, h.address].some((v) =>
            v?.toLocaleLowerCase("bg").includes(needle),
          ),
        )
      : hotels;
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name, "bg"));
  }, [hotels, search]);

  const handleOpenCreate = () => {
    setEditingHotel(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (hotel: HotelDto) => {
    setEditingHotel(hotel);
    setDialogOpen(true);
  };

  const handleSubmitForm = async (data: HotelInput) => {
    if (editingHotel) {
      await updateMutation.mutateAsync({ hotelId: editingHotel.id, input: data });
    } else {
      await createMutation.mutateAsync(data);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Платформа"
        title="Хотели"
        description="Глобален справочник на хотелите за всички състезания. Капацитетът се задава отделно за всяко състезание."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-80">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Търсене по име или адрес..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button onClick={handleOpenCreate} className="shrink-0">
          <Plus className="mr-2 h-4 w-4" />
          Нов хотел
        </Button>
      </div>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[200px]">Име</TableHead>
              <TableHead className="min-w-[120px]">Кратко име</TableHead>
              <TableHead className="min-w-[200px]">Адрес</TableHead>
              <TableHead className="w-[80px] text-right">Действия</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <TableRow key={idx}>
                  <TableCell>
                    <Skeleton className="h-5 w-48" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-24" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-5 w-64" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Skeleton className="ml-auto h-8 w-10" />
                  </TableCell>
                </TableRow>
              ))
            ) : isError ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="h-32 text-center text-destructive"
                >
                  Хотелите не можаха да бъдат заредени. Опитайте отново.
                </TableCell>
              </TableRow>
            ) : visibleHotels.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="h-32 text-center text-muted-foreground"
                >
                  <Hotel className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  {hotels.length === 0
                    ? "Все още няма добавени хотели."
                    : "Няма хотели, отговарящи на търсенето."}
                </TableCell>
              </TableRow>
            ) : (
              visibleHotels.map((hotel) => (
                <TableRow key={hotel.id}>
                  <TableCell className="font-medium">{hotel.name}</TableCell>
                  <TableCell>
                    {hotel.shortName ? (
                      <Badge variant="outline" className="font-semibold">
                        {hotel.shortName}
                      </Badge>
                    ) : (
                      <span className="text-xs italic text-muted-foreground">
                        Няма зададено
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[360px] text-sm">
                    {hotel.address ? (
                      <div className="truncate" title={hotel.address}>
                        {hotel.address}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEdit(hotel)}
                      title="Редактирай хотел"
                    >
                      <Edit2 className="h-4 w-4" />
                      <span className="sr-only">Редактирай</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <HotelFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        hotel={editingHotel}
        onSubmit={handleSubmitForm}
      />
    </div>
  );
}
