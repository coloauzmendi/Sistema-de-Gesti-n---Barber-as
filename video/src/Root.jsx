import { Composition } from "remotion";
import { Demo, DURATION } from "./Demo.jsx";

export const Root = () => (
  <Composition
    id="Demo"
    component={Demo}
    durationInFrames={DURATION}
    fps={30}
    width={1080}
    height={1920}
  />
);
