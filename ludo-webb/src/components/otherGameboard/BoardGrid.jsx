import BaseArea from "./BaseArea";
import CellArea from "./CellArea";
import HomeArea from "./HomeArea";

const BoardGrid = ({ pawnsGroupedByPlayer, allDiceValues, players }) => {

  return (
    <div
      className="
        grid 
        grid-cols-[1fr_0.5fr_1fr] 
        grid-rows-[1fr_0.5fr_1fr]
        w-full aspect-square border-[0.5px] border-black/30 font-bold
      "
    >
      {/* Top row */}
      <BaseArea {...{ pawnsGroupedByPlayer, allDiceValues, players }} color="red" players={players} position="topLeft" />

      {/* ✅ position="top" */}
      <CellArea
        {...{ pawnsGroupedByPlayer }}
        areaId={3}
        position="top"
      />

      <BaseArea {...{ pawnsGroupedByPlayer, allDiceValues, players }} color="green" players={players} position="topRight" />

      {/* Middle row */}
      {/* ✅ position="left" */}
      <CellArea
        {...{ pawnsGroupedByPlayer }}
        areaId={2}
        position="left"
      />

      <HomeArea pawnsGroupedByPlayer={pawnsGroupedByPlayer} />

      {/* ✅ position="right" */}
      <CellArea
        {...{ pawnsGroupedByPlayer }}
        areaId={4}
        position="right"
      />

      {/* Bottom row */}
      <BaseArea {...{ pawnsGroupedByPlayer, allDiceValues, players }} color="blue" players={players} position="bottomLeft" />

      {/* ✅ position="bottom" */}
      <CellArea
        {...{ pawnsGroupedByPlayer }}
        areaId={1}
        position="bottom"
      />

      <BaseArea {...{ allDiceValues, pawnsGroupedByPlayer, players }} color="yellow" position="bottomRight" />
    </div>
  );
};

export default BoardGrid;
