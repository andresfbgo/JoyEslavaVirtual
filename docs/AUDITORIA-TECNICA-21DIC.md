# Auditoría técnica — Joy Eslava Virtual (2026-12-21)

## Hallazgos y correcciones aplicadas
1. **AvatarFactory.setOptions fugaba** materiales y textura de etiqueta en cada edición: añadido `disposeAvatar()` y `AvatarFactory.dispose()`; gafas con material compartido `GLASSES_MAT` no liberado por avatar. Geometrías `GEO` compartidas: nunca dispose por avatar.
2. **TheatreGeometry.dispose** solo liberaba geometrías: ahora materiales/texturas no compartidos, `InstancedMesh.dispose()`, removeFromParent/clear. `BOX/CYL/MAT` compartidos se conservan.
3. **SessionLighting.dispose** dejaba luces en escena: ahora retira spots+targets, ambient, key, ring, confeti y limpia `scene.fog`.
4. **CameraDirector** sin dispose y listeners huérfanos: `AbortController` en todos los gestos + `dispose()` que quita `reel-mode`.
5. **StoryCardGenerator CORS/captura**: sin `preserveDrawingBuffer` la captura debe ir en el mismo frame del render (ya se renderiza antes); `SecurityError` (canvas tainted por imagen externa sin CORS) ahora degrada a tarjeta sin captura en vez de romper. Regla: nunca dibujar imágenes externas sin `crossOrigin='anonymous'` + cabeceras CORS, o el PNG queda bloqueado.
6. **RadioJoyPlayer iOS/IG WebView**: el embed de Spotify no suena por autoplay; solo tras toque del usuario (ya era así al pulsar tema). Añadido `referrerPolicy` y `destroy()` que pone `about:blank` antes de retirar el iframe para cortar audio.
7. **Draw calls**: columnas InstancedMesh, geometrías/materiales compartidos, confeti en un `Points`, etiquetas sprite 1 textura/avatar. Riesgo restante: 80 avatares ≈ 8 meshes + sprite = ~720 draw calls; mitigación fase 2: ocultar etiquetas lejanas, fusionar partes estáticas por avatar o LOD por distancia, cap de pixelRatio a 2 y sin sombras dinámicas.
8. **Audio**: no crear AudioContext sin gesto; en iOS reanudar en el handler del toque. Spotify embed es la vía segura, sin archivos propios.

## Verificación
`node --check` en verde en scene/*.js y components/*.js tras los cambios.
