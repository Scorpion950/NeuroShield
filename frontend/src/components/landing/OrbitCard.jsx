import React from 'react';

const OrbitCard = React.forwardRef(function OrbitCard(
  { icon: Icon, title, indexLabel, isStatic = false, onHoverChange },
  ref
) {
  return (
    <div
      ref={ref}
      className={`ns-orbit-card ${isStatic ? 'is-static' : ''}`.trim()}
      onPointerEnter={() => onHoverChange?.(true)}
      onPointerLeave={() => onHoverChange?.(false)}
    >
      <span className="ns-orbit-icon" aria-hidden="true">
        <Icon size={16} strokeWidth={1.8} />
      </span>
      <span className="ns-orbit-title">{title}</span>
      {indexLabel ? <span className="ns-orbit-index" aria-hidden="true">{indexLabel}</span> : null}
    </div>
  );
});

export default OrbitCard;
