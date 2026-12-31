# PENDIENTES Y HOJA DE RUTA | MAGNETICA

## Anatomías pendientes de volumen 3D (Fase 6)
La arquitectura de protocolos ya identifica las siguientes regiones para ampliación futura:
- Columna Cervical, Dorsal y Lumbar
- Rodilla, Hombro, Tobillo y Muñeca (MSK)
- Abdomen, Pelvis, Próstata y Mama
- Angiorresonancia (TOF 3D) y Cardiorresonancia (Cine bSSFP con gating cardíaco dinámico)

## Mejoras técnicas y científicas futuras
1. **Volumen anatómico real precargado (NIfTI BrainWeb/IXI)**: incluir descarga/empaquetado opcional de un volumen cerebral real segmentado con licencia abierta verificada, complementando el fantoma cerebral volumétrico actual y el importador local NIfTI/DICOM ya operativo.
2. **Simulador de ecuaciones de Bloch / Extended Phase Graph (EPG)**: para modelar con mayor precisión el desenfoque T2 en trenes largos de ecos (TSE), ángulos de refocalización variables y artefactos de banda en bSSFP.
3. **Secuencias avanzadas adicionales**: TOF angiográfico con efecto *in-flow*, Dixon multipunto real (mapas Agua / Grasa / In-phase / Out-of-phase), SWI con mapa de fase y susceptibilidad 3D.
4. **Visor 3D WebGL (Three.js)**: representación 3D interactiva del gantry, camilla, paciente, bobinas y planos de corte del Stack en tiempo real (actualmente implementado mediante esquema SVG interactivo en `Paciente / Equipo`).
5. **Web Workers dedicado para reconstrucciones 3D de alta matriz (`512×512`)**: para mantener 60 fps incluso en stacks de 128+ cortes con múltiples artefactos en espacio K.
6. **Pruebas en Windows nativo**: verificar `INICIAR_SIMULADOR.bat` e `INSTALAR_DEPENDENCIAS.bat` directamente en Windows 10/11 (desarrollados y validados sintácticamente en Linux; no fue posible ejecutar `.bat` en este entorno Linux).
