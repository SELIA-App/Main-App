import { Link } from "@tanstack/react-router";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Button } from "../components/ui/button";

export function HomePage() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-4xl font-extrabold tracking-tight">
          Register for SELIA competitions
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Sign in or create an account, pick an event and category, and enroll.
          Organizers manage events and browse participants from the admin area.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Participant registration</CardTitle>
            <CardDescription>
              Enroll in an open event. You can sign in with password, GitHub, or
              Discord.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/register">Go to registration</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Admin</CardTitle>
            <CardDescription>
              Create events and categories, and browse who registered. Requires
              an admin role.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link to="/admin">Open admin</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
