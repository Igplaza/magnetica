# MODELO FÍSICO | MAGNETICA

> **Descargo educativo:** Todas las ecuaciones, constantes tisulares y estimaciones de SAR/PNS son modelos docentes simplificados. No reemplazan la física exacta de secuencias propietarias ni tienen validez clínica.

## 1. Propiedades tisulares de referencia (1,5 T y 3,0 T)
Basadas en rangos publicados de literatura científica de RM (Stanisz et al., 2005; Bottomley et al., 1984; Wansapura et al., 1999):

| Tejido | T1 1,5 T (ms) | T1 3,0 T (ms) | T2 1,5 T (ms) | T2* 1,5 T / 3,0 T (ms) | PD rel. | ADC (10⁻³ mm²/s) | Fracción grasa |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Aire | 1 | 1 | 0,1 | 0,1 / 0,1 | 0,00 | 0,00 | 0,00 |
| LCR (CSF) | 4000 | 4300 | 2000 | 1200 / 900 | 1,00 | 3,00 | 0,00 |
| Sustancia Gris (SG) | 1120 | 1330 | 95 | 66 / 48 | 0,86 | 0,85 | 0,00 |
| Sustancia Blanca (SB) | 780 | 830 | 72 | 53 / 42 | 0,77 | 0,72 | 0,00 |
| Grasa | 260 | 360 | 85 | 55 / 35 | 0,98 | 0,15 | 1,00 |
| Músculo | 1000 | 1410 | 45 | 32 / 24 | 0,80 | 1,20 | 0,05 |
| Hueso Cortical | 500 | 600 | 1,0 | 0,5 / 0,4 | 0,08 | 0,00 | 0,00 |
| Sangre (Flujo) | 1440 | 1930 | 180 | 90 / 55 | 0,90 | 1,80 | 0,00 |
| Foco educativo (Lesión) | 1480 | 1750 | 165 | 110 / 80 | 0,94 | 0,45 | 0,00 |

## 2. Ecuaciones analíticas de señal
- **Spin Echo / Turbo Spin Echo (`T1_SE`, `T2_TSE`, `PD_TSE`)**:
  $$S = PD \cdot \left(1 - e^{-TR/T_1}\right) \cdot e^{-TE/T_2} \cdot f_{\text{refoc}}$$
  En vasos sanguíneos se aplica vacío de flujo (*flow void*) en SE/TSE/IR.
- **Inversion Recovery (`FLAIR`, `STIR`)**:
  $$S = PD \cdot \left|1 - 2e^{-TI/T_1} + e^{-TR/T_1}\right| \cdot e^{-TE/T_2}$$
  El punto de anulación tisular ocurre aproximadamente en $TI_{\text{null}} \approx 0.693 \cdot T_1$ (~2500–2800 ms para LCR en FLAIR; ~165–210 ms para grasa en STIR).
- **Gradient Echo Spoiled (`SURVEY`, `GRE_FFE`, `T1_3D`)** (Ecuación de Ernst):
  $$S = PD \cdot \frac{\sin(\alpha)\,(1 - e^{-TR/T_1})}{1 - \cos(\alpha)\,e^{-TR/T_1}} \cdot e^{-TE/T_2^*}$$
- **Balanced SSFP (`BSSFP`)**:
  $$S \propto PD \cdot \frac{\sin(\alpha)}{1 + \cos(\alpha) + (1 - \cos(\alpha))\,(T_1/T_2)} \cdot e^{-TE/T_2}$$
- **Difusión (`DWI`) y Mapa `ADC`**:
  $$S(b) = S_{T2} \cdot e^{-b \cdot ADC}, \qquad ADC = -\frac{1}{b}\,\ln\!\left(\frac{S(b)}{S(0)}\right)$$

## 3. Cálculos dinámicos
- **SNR relativo**: proporcional a $B_0 \cdot V_{\text{vóxel}} \cdot \sqrt{\frac{\text{NSA} \cdot N_{\text{pe}} \cdot \text{Halfscan}}{\text{BW} \cdot R_{\text{SENSE}}}} / g(R)$, donde el factor $g$ penaliza aceleraciones paralelas altas.
- **Duración de secuencia**: diferencia 2D multislice, 3D volumétrico, TSE (división por `Turbo Factor`), DWI/EPI (`EPI factor`, valores $b$ y direcciones), `NSA`, `Oversampling`, `Halfscan`, `SENSE`, `Compressed SENSE` (aproximación educativa) y gating fisiológico.
- **Water-Fat Shift (Desplazamiento Químico Tipo 1)**: $\Delta f_{\text{agua-grasa}} \approx 224\text{ Hz}$ a 1,5 T y $447\text{ Hz}$ a 3,0 T; $\text{WFS (px)} = \Delta f / \text{BW (Hz/px)}$.
- **Volumen parcial**: el motor MPR promedia múltiples submuestras a lo largo del vector normal del corte cuando el espesor es $\ge 2$ mm, además de la interpolación trilineal en el volumen 3D.
- **Supuestos y aproximaciones**: `SENSE`, `Compressed SENSE`, `SPIR/SPAIR/Dixon` y `SAR/PNS` son aproximaciones educativas transparentes; no se reproducen algoritmos propietarios de fabricantes.
