import { memo, useId } from "react";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

const kits = ["#F1CC73", "#8DD5FC", "#F3A39B", "#DBB8FB", "#94E2C2"];

export function kitColor(team: string) {
  return kits[
    Array.from(team).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
      kits.length
  ];
}

const shirt =
  "M25 12 36 7Q48 13 60 7L71 12Q76 14 82 21L94 37 76 47 71 39 73 81Q48 86 23 81L25 39 20 47 2 37 14 21Q20 14 25 12Z";

export function CricketKit({ color, size }: { color: string; size: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const sheen = `kit-sheen-${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 96 88">
      <Path d={shirt} fill={color} stroke="#0A2018" strokeWidth={2} />
      <Defs>
        <LinearGradient id={sheen} x2="100%" y2="35%">
          <Stop offset="0" stopColor="#081D20" stopOpacity={0.42} />
          <Stop offset="0.46" stopColor="#F5FFF0" stopOpacity={0.25} />
          <Stop offset="1" stopColor="#081D20" stopOpacity={0.35} />
        </LinearGradient>
      </Defs>
      <Path d={shirt} fill={`url(#${sheen})`} />
      <Path
        d="M25 12 31 10 27 30 25 73 23 81 25 39 20 47 15 44Z"
        fill="#102F27"
        opacity={0.36}
      />
      <Path
        d="M71 12 65 10 69 30 71 73 73 81 71 39 76 47 81 44Z"
        fill="#102F27"
        opacity={0.36}
      />
      <Path d="M36 7Q48 13 60 7L63 10 48 24 33 10Z" fill="#102922" />
      <Path
        d="M34 10 48 22 62 10M5 36 20 44M91 36 76 44"
        fill="none"
        stroke="#F4FAE7"
        strokeOpacity={0.8}
        strokeWidth={2}
      />
      <Path
        d="M27 14 19 19 11 31M69 14 77 19 85 31M29 76Q48 81 67 76"
        fill="none"
        stroke="#F4FAE7"
        strokeOpacity={0.37}
        strokeWidth={1.5}
      />
    </Svg>
  );
}

export const CricketOutfield = memo(function CricketOutfield() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const grass = `outfield-grass-${id}`;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox="0 0 360 560"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id={grass} x2="0%" y2="100%">
          <Stop offset="0" stopColor="#4A915A" />
          <Stop offset="0.55" stopColor="#347348" />
          <Stop offset="1" stopColor="#235B3D" />
        </LinearGradient>
      </Defs>
      <Rect width={360} height={560} fill={`url(#${grass})`} />
      {[0, 80, 160, 240, 320, 400, 480].map((y) => (
        <Rect
          key={y}
          y={y}
          width={360}
          height={40}
          fill="#B7E994"
          opacity={0.09}
        />
      ))}
      <Rect
        x={5}
        y={8}
        width={350}
        height={544}
        fill="none"
        stroke="#D6EDC0"
        strokeWidth={1.5}
        strokeOpacity={0.42}
      />
      <Rect
        x={155}
        y={208}
        width={50}
        height={144}
        rx={2}
        fill="#BDAD72"
        fillOpacity={0.72}
        stroke="#D9C98D"
        strokeOpacity={0.65}
      />
      <Path
        d="M153 222H207M153 234H207M153 326H207M153 338H207M162 217V239M198 217V239M162 321V343M198 321V343"
        stroke="#FFF2CB"
        strokeWidth={1.5}
        fill="none"
      />
      <Path
        d="M176 225H184M176 335H184"
        stroke="#183C2B"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
});
