/** Contrato definido na página 2 do enunciado. */
export interface AwardInterval {
  producer: string;
  interval: number;
  previousWin: number;
  followingWin: number;
}

export interface AwardIntervals {
  min: AwardInterval[];
  max: AwardInterval[];
}

export interface ProducerWin {
  producerId: number;
  producer: string;
  year: number;
}
