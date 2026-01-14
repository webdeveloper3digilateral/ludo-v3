export default function handleCapture(movedPawn, allPawnsAfterMove){
    let hasCaptured = 0;
    let occupants = []
    let capturedPawnIds = [];
    let kills = 0;
    const SAFE_IDS = new Set([14, 4]);
    const parts = movedPawn.currentPosition.split("-");
    const cellNum = Number.parseInt(parts[4], 10);

    const canCaptureHere = (() => {
      if (movedPawn.type === "center" || movedPawn.type === "home") return false;
      return !SAFE_IDS.has(cellNum);
    })();

    if (canCaptureHere) {
        occupants = allPawnsAfterMove
        .filter(p => 
          p.type === "main" &&
          p.currentPosition === movedPawn.currentPosition &&
          p.color !== movedPawn.color
        );

      if (occupants.length > 0) {
        hasCaptured = 1
        occupants.forEach((occ) => {
          if (!occ.hasHeart){
            kills += 1;
          } else if(movedPawn.hasHeart && occ.hasHeart){
            kills += 1;
          }
          capturedPawnIds.push(occ.id);
        });
      }
    }
    return {hasCaptured, capturedPawnIds, kills}
}