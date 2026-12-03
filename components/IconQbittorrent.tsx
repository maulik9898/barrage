import React from "react";

/**
 * qBittorrent mark ("qb" in a circle) drawn in the Tabler outline style
 * (24x24, 2px round strokes, currentColor) so it matches @tabler/icons.
 */
const IconQbittorrent = ({
  size = 24,
  stroke = 2,
  color = "currentColor",
  ...props
}: Omit<React.SVGProps<SVGSVGElement>, "stroke" | "ref"> & {
  size?: number | string;
  stroke?: number | string;
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className="icon icon-tabler icon-tabler-qbittorrent"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    strokeWidth={stroke}
    stroke={color}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <circle cx="12" cy="12" r="9" />
    <circle cx="8.25" cy="13" r="2" />
    <path d="M10.25 11v6.5" />
    <circle cx="15.75" cy="13" r="2" />
    <path d="M13.75 7v8" />
  </svg>
);

export default IconQbittorrent;
