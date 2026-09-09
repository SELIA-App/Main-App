import { useLogto, type IdTokenClaims } from "@logto/react";
import { useEffect, useState } from "react";

export type IdClaims = IdTokenClaims & {
  given_name?: string;
  middle_name?: string;
  family_name?: string;
  birthdate?: string;
};

export function useIdClaims(): IdClaims | null {
  const [claims, setClaims] = useState<IdClaims | null>(null);
  const logto = useLogto();

  useEffect(() => {
    logto.getIdTokenClaims().then(res => {
      if (res == null) return;
      setClaims(res);
    });
  }, []);

  return claims;
}
