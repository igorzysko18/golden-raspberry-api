import type { AwardInterval, AwardIntervals, ProducerWin } from './award-interval';
import type { ProducerAwardRepository } from './producer-award.repository';

export class AwardIntervalService {
  constructor(private readonly repository: ProducerAwardRepository) {}

  getAwardIntervals(): AwardIntervals {
    return calculateAwardIntervals(this.repository.findWinningYears());
  }
}

/**
 * Recebe as vitórias ordenadas por produtor e ano (anos distintos) e devolve
 * todos os intervalos empatados no menor e no maior valor, em uma única passada.
 * Guarda apenas a vitória anterior e os empatados: a memória não depende do volume.
 */
export function calculateAwardIntervals(wins: Iterable<ProducerWin>): AwardIntervals {
  const result: AwardIntervals = { min: [], max: [] };
  let minInterval = Number.POSITIVE_INFINITY;
  let maxInterval = Number.NEGATIVE_INFINITY;

  const register = (candidate: AwardInterval): void => {
    if (candidate.interval < minInterval) {
      minInterval = candidate.interval;
      result.min = [candidate];
    } else if (candidate.interval === minInterval) {
      result.min.push(candidate);
    }

    if (candidate.interval > maxInterval) {
      maxInterval = candidate.interval;
      result.max = [candidate];
    } else if (candidate.interval === maxInterval) {
      result.max.push(candidate);
    }
  };

  let previous: ProducerWin | undefined;
  for (const following of wins) {
    if (previous?.producerId === following.producerId) {
      register({
        producer: following.producer,
        interval: following.year - previous.year,
        previousWin: previous.year,
        followingWin: following.year,
      });
    }
    previous = following;
  }

  return result;
}
