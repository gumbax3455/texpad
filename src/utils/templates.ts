import { FileKind, Project, ProjectAsset, ProjectFile, TemplateId } from '../types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function inferFileKind(path: string): FileKind {
  const lower = path.toLowerCase();
  if (lower.endsWith('.tex') || lower.endsWith('.sty') || lower.endsWith('.cls')) return 'tex';
  if (lower.endsWith('.bib')) return 'bib';
  return 'other';
}

export function createSampleDiagramDataUrl(): { dataUrl: string; mimeType: string; size: number } {
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="360" viewBox="0 0 880 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f4faf7"/>
      <stop offset="100%" stop-color="#e5f2eb"/>
    </linearGradient>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#145338"/>
    </marker>
  </defs>
  <rect width="880" height="360" rx="12" fill="url(#bg)" stroke="#b5d3c3" stroke-width="2"/>
  <text x="440" y="38" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="700" fill="#0f291e">Adaptive Spectral-Element Solver Pipeline</text>
  <text x="440" y="58" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#3a604e">Four-stage residual-driven p-refinement architecture</text>

  <g transform="translate(42,95)">
    <rect width="168" height="108" rx="10" fill="#ffffff" stroke="#195c3f" stroke-width="2"/>
    <rect width="168" height="28" rx="10" fill="#143d2b"/>
    <rect y="18" width="168" height="10" fill="#143d2b"/>
    <text x="84" y="19" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#e8f5ee">1. Mesh Partition</text>
    <text x="84" y="55" text-anchor="middle" font-family="monospace" font-size="12" fill="#10251b">Omega = U K_i</text>
    <text x="84" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Gauss-Lobatto nodes</text>
    <text x="84" y="94" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Initial order p = 4</text>
  </g>

  <line x1="212" y1="149" x2="248" y2="149" stroke="#145338" stroke-width="2.2" marker-end="url(#arrow)"/>

  <g transform="translate(252,95)">
    <rect width="168" height="108" rx="10" fill="#ffffff" stroke="#195c3f" stroke-width="2"/>
    <rect width="168" height="28" rx="10" fill="#195c3f"/>
    <rect y="18" width="168" height="10" fill="#195c3f"/>
    <text x="84" y="19" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">2. Operator Eval</text>
    <text x="84" y="55" text-anchor="middle" font-family="monospace" font-size="12" fill="#10251b">L_h u_h = f_h</text>
    <text x="84" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Sum-factorization</text>
    <text x="84" y="94" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">O(p^(d+1)) flops</text>
  </g>

  <line x1="422" y1="149" x2="458" y2="149" stroke="#145338" stroke-width="2.2" marker-end="url(#arrow)"/>

  <g transform="translate(462,95)">
    <rect width="168" height="108" rx="10" fill="#ffffff" stroke="#195c3f" stroke-width="2"/>
    <rect width="168" height="28" rx="10" fill="#228b5b"/>
    <rect y="18" width="168" height="10" fill="#228b5b"/>
    <text x="84" y="19" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#ffffff">3. Error Estimator</text>
    <text x="84" y="55" text-anchor="middle" font-family="monospace" font-size="12" fill="#10251b">eta_K &lt;= tol</text>
    <text x="84" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Modal decay fit</text>
    <text x="84" y="94" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Dorfler marking</text>
  </g>

  <line x1="632" y1="149" x2="668" y2="149" stroke="#145338" stroke-width="2.2" marker-end="url(#arrow)"/>

  <g transform="translate(672,95)">
    <rect width="168" height="108" rx="10" fill="#ffffff" stroke="#195c3f" stroke-width="2"/>
    <rect width="168" height="28" rx="10" fill="#0f291e"/>
    <rect y="18" width="168" height="10" fill="#0f291e"/>
    <text x="84" y="19" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#e8f5ee">4. hp-Refinement</text>
    <text x="84" y="55" text-anchor="middle" font-family="monospace" font-size="12" fill="#10251b">p -&gt; p + 1</text>
    <text x="84" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Mortar projection</text>
    <text x="84" y="94" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="#466355">Converged state</text>
  </g>

  <path d="M 546 205 L 546 258 L 336 258 L 336 210" fill="none" stroke="#228b5b" stroke-width="2" stroke-dasharray="5,4" marker-end="url(#arrow)"/>
  <rect x="372" y="244" width="138" height="24" rx="12" fill="#ffffff" stroke="#99c5ae"/>
  <text x="441" y="260" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#143d2b">Iterate if eta_K &gt; tol</text>

  <rect x="42" y="294" width="798" height="42" rx="8" fill="#ffffff" stroke="#c8dfd3"/>
  <text x="60" y="319" font-family="system-ui, sans-serif" font-size="11.5" fill="#2c4a3c">Throughput scaling: 1.84x speedup at p=8 relative to uniform refinement across 10^5 DOF benchmark meshes.</text>
</svg>`;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 880;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Draw crisp vector-style raster PNG directly on canvas so it is immediately a synchronous valid PNG
        const grad = ctx.createLinearGradient(0, 0, 880, 360);
        grad.addColorStop(0, '#f4faf7');
        grad.addColorStop(1, '#e5f2eb');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 880, 360);
        ctx.strokeStyle = '#b5d3c3';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, 878, 358);

        ctx.fillStyle = '#0f291e';
        ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Adaptive Spectral-Element Solver Pipeline', 440, 38);
        ctx.fillStyle = '#3a604e';
        ctx.font = '12px system-ui, -apple-system, sans-serif';
        ctx.fillText('Four-stage residual-driven p-refinement architecture', 440, 58);

        const boxes = [
          { x: 42, header: '#143d2b', title: '1. Mesh Partition', eq: 'Omega = U K_i', l1: 'Gauss-Lobatto nodes', l2: 'Initial order p = 4' },
          { x: 252, header: '#195c3f', title: '2. Operator Eval', eq: 'L_h u_h = f_h', l1: 'Sum-factorization', l2: 'O(p^(d+1)) flops' },
          { x: 462, header: '#228b5b', title: '3. Error Estimator', eq: 'eta_K <= tol', l1: 'Modal decay fit', l2: 'Dorfler marking' },
          { x: 672, header: '#0f291e', title: '4. hp-Refinement', eq: 'p -> p + 1', l1: 'Mortar projection', l2: 'Converged state' },
        ];

        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#195c3f';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(b.x, 95, 168, 108, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = b.header;
          ctx.beginPath();
          ctx.roundRect(b.x, 95, 168, 28, [10, 10, 0, 0]);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.fillText(b.title, b.x + 84, 113);

          ctx.fillStyle = '#10251b';
          ctx.font = '12px monospace';
          ctx.fillText(b.eq, b.x + 84, 150);

          ctx.fillStyle = '#466355';
          ctx.font = '11px system-ui, sans-serif';
          ctx.fillText(b.l1, b.x + 84, 172);
          ctx.fillText(b.l2, b.x + 84, 189);

          if (i < boxes.length - 1) {
            const ax1 = b.x + 170;
            const ax2 = b.x + 206;
            ctx.strokeStyle = '#145338';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(ax1, 149);
            ctx.lineTo(ax2, 149);
            ctx.stroke();
            ctx.fillStyle = '#145338';
            ctx.beginPath();
            ctx.moveTo(ax2 + 4, 149);
            ctx.lineTo(ax2 - 4, 144);
            ctx.lineTo(ax2 - 4, 154);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Feedback loop
        ctx.strokeStyle = '#228b5b';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(546, 205);
        ctx.lineTo(546, 258);
        ctx.lineTo(336, 258);
        ctx.lineTo(336, 210);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#99c5ae';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(372, 244, 138, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#143d2b';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText('Iterate if eta_K > tol', 441, 260);

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#c8dfd3';
        ctx.beginPath();
        ctx.roundRect(42, 294, 798, 42, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2c4a3c';
        ctx.font = '11.5px system-ui, sans-serif';
        ctx.fillText(
          'Throughput scaling: 1.84x speedup at p=8 relative to uniform refinement across 10^5 DOF benchmark meshes.',
          441,
          319
        );

        const pngUrl = canvas.toDataURL('image/png');
        return { dataUrl: pngUrl, mimeType: 'image/png', size: Math.round(pngUrl.length * 0.75) };
      }
    } catch {
      // Fallback to SVG data URL
    }
  }

  const encoded = `data:image/svg+xml;base64,${btoa(svgMarkup)}`;
  return { dataUrl: encoded, mimeType: 'image/svg+xml', size: svgMarkup.length };
}

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  description: string;
  badge: string;
}

export const ACADEMIC_TEMPLATES: TemplateMeta[] = [
  {
    id: 'blank',
    name: 'Blank Article',
    description: 'Clean single-column article with minimal preamble and equation setup.',
    badge: 'Minimal',
  },
  {
    id: 'ieee',
    name: 'Academic / IEEE Paper',
    description: 'Structured conference paper with abstract, methodology, tables, and BibTeX.',
    badge: 'Paper',
  },
  {
    id: 'lab',
    name: 'Lab Report',
    description: 'Experimental apparatus, measurements table, uncertainty analysis, and discussion.',
    badge: 'Report',
  },
  {
    id: 'thesis',
    name: 'Thesis Chapter',
    description: 'Multi-file monograph layout with theorems, proofs, and appendix inclusion.',
    badge: 'Thesis',
  },
  {
    id: 'beamer',
    name: 'Presentation (Beamer)',
    description: 'Slide deck using frame environments for crisp mathematical presentations.',
    badge: 'Slides',
  },
];

const DEFAULT_MAIN_TEX = String.raw`\documentclass[11pt]{article}
\usepackage{amsmath,amssymb,graphicx}

\newcommand{\R}{\mathbb{R}}
\newcommand{\norm}[1]{\left\lVert #1 \right\rVert}

\title{Adaptive Spectral-Element Methods for Anisotropic Diffusion Systems}
\author{Elena Vance \quad Marcus Lindqvist \quad Priya Subramanian}
\date{December 2026}

\begin{document}

\maketitle

\begin{abstract}
We formulate a residual-driven $hp$-adaptive spectral-element discretization for anisotropic elliptic and parabolic diffusion operators on curvilinear domains. By coupling nodal Gauss--Lobatto quadrature with a modal Legendre decay estimator, the scheme achieves exponential convergence in smooth regions while isolating boundary layers and corner singularities. Numerical experiments demonstrate a $1.84\times$ reduction in wall-clock time at polynomial degree $p=8$ compared to uniform refinement, confirming theoretical error bounds established in earlier spectral literature \cite{karniadakis2005,canuto2007}.
\end{abstract}

\section{Introduction}
High-order spectral-element methods combine the geometric flexibility of finite elements with the exponential convergence properties of global orthogonal polynomials \cite{gottlieb1977}. In heterogeneous transport regimes—such as magnetized plasma confinement and subsurface contaminant plumes—the diffusion tensor $\mathbf{D}(\mathbf{x}) \in \R^{d \times d}$ exhibits strong anisotropy ratios exceeding $10^4 : 1$.

Classical low-order discretizations suffer from artificial cross-wind numerical diffusion unless the mesh is strictly aligned with the principal eigenvectors of $\mathbf{D}$ \cite{babuska1994}. Conversely, uniform $p$-enrichment wastes degrees of freedom in regions where the solution gradient is already well resolved.

\begin{equation}
  -\nabla \cdot \bigl( \mathbf{D}(\mathbf{x}) \nabla u(\mathbf{x}) \bigr) + \sigma(\mathbf{x}) u(\mathbf{x}) = f(\mathbf{x}), \qquad \mathbf{x} \in \Omega \subset \R^d.
  \label{eq:model-pde}
\end{equation}

Our primary contributions in this workspace manuscript are threefold:
\begin{itemize}
  \item A sum-factorized local operator evaluation requiring $\mathcal{O}(p^{d+1})$ floating-point operations per element.
  \item A parameter-free modal decay indicator $\eta_K$ driving simultaneous $h$-splitting and $p$-enrichment.
  \item Benchmarks across non-conforming mortar interfaces verifying optimal $H^1(\Omega)$ convergence \cite{hesthaven2007}.
\end{itemize}

\section{Variational Formulation and Discretization}
Let $\mathcal{T}_h = \{K_i\}_{i=1}^M$ denote a conforming or mortar-coupled partition of the bounded Lipschitz domain $\Omega$. On each reference element $\hat{K} = [-1,1]^d$, we construct the tensor-product Lagrange basis $\{\ell_j\}_{j=0}^p$ anchored at the $(p+1)$ Gauss--Lobatto--Legendre (GLL) quadrature points.

\begin{definition}[Energy Norm]
For any trial function $v \in H_0^1(\Omega)$, the anisotropic energy norm induced by Equation~\eqref{eq:model-pde} is defined by
\[
  \norm{v}_{\mathcal{E}}^2 = \int_{\Omega} \bigl( \nabla v^\top \mathbf{D} \nabla v + \sigma v^2 \bigr)\, d\mathbf{x}.
\]
\end{definition}

\subsection{Modal Error Estimator}
Transforming the nodal coefficients on element $K$ into hierarchical Legendre modes $\hat{u}_k$ reveals the local regularity index. Let $\mathbf{V}$ be the Vandermonde matrix mapping modal coefficients to GLL nodes. The local error indicator is evaluated as:
\begin{align}
  \eta_K^2 &= \sum_{|\mathbf{k}|_\infty = p} \frac{2}{2k_1 + 1} \frac{2}{2k_2 + 1} |\hat{u}_{\mathbf{k}}|^2 + h_K^2 \norm{f + \nabla \cdot (\mathbf{D} \nabla u_h) - \sigma u_h}_{L^2(K)}^2, \\
  \theta_K &= \frac{\log |\hat{u}_{p}| - \log |\hat{u}_{p-2}|}{\log p - \log(p-2)}.
\end{align}

When the estimated Sobolev decay rate satisfies $\theta_K > 2.5$, the element is marked for $p$-enrichment ($p_K \leftarrow p_K + 1$); otherwise, isotropic or anisotropic $h$-refinement is triggered \cite{schwab1998}.

\begin{figure}
  \centering
  \includegraphics[width=0.92\textwidth]{diagram.png}
  \caption{Four-stage adaptive spectral-element solver pipeline showing residual feedback and mortar projection.}
  \label{fig:pipeline}
\end{figure}

\section{Numerical Benchmarks}
To validate the pipeline depicted in Figure~\ref{fig:pipeline}, we consider a two-dimensional rotated boundary-layer problem with anisotropy ratio $\epsilon^{-1} = 10^3$ and exact manufactured solution:
\[
  u_{\text{exact}}(x, y) = \sin(\pi x)\sin(\pi y) + \exp\!\left(-\frac{(x - 0.5)^2 + 4(y - 0.5)^2}{\epsilon}\right).
\]

Table~\ref{tab:convergence} summarizes the $L^2$ error, energy-norm error, and total degrees of freedom across uniform and $hp$-adaptive strategies.

\begin{table}
  \centering
  \caption{Convergence comparison for the anisotropic boundary-layer benchmark at tolerance $10^{-8}$.}
  \label{tab:convergence}
  \begin{tabular}{l r r r r}
    \toprule
    Strategy & Elements & Max Order $p$ & Total DOFs & $\norm{u - u_h}_{L^2}$ \\
    \midrule
    Uniform $h$ ($p=2$) & 4096 & 2 & 16,641 & $4.12 \times 10^{-4}$ \\
    Uniform $p$ ($p=8$) & 256 & 8 & 16,641 & $1.87 \times 10^{-6}$ \\
    Pure $h$-adaptive & 1,420 & 3 & 12,884 & $9.45 \times 10^{-7}$ \\
    Proposed $hp$-adaptive & 312 & 9 & 8,910 & $6.21 \times 10^{-9}$ \\
    \bottomrule
  \end{tabular}
\end{table}

\subsection{Matrix-Free Tensor Contractions}
Using sum-factorization, the element stiffness matrix is never explicitly assembled. Instead, directional derivatives along reference coordinates $(\xi_1, \xi_2)$ are applied via one-dimensional differentiation matrices $\mathbf{D}_{1D} \in \R^{(p+1)\times(p+1)}$:
\begin{equation}
  (\nabla_{\xi} u_h)_{i,j} = \begin{pmatrix} \sum_{m=0}^p (\mathbf{D}_{1D})_{i,m} u_{m,j} \\ \sum_{n=0}^p (\mathbf{D}_{1D})_{j,n} u_{i,n} \end{pmatrix}.
\end{equation}
This structure aligns naturally with vector SIMD lanes and minimizes cache pressure on modern multi-core architectures \cite{deville2002}.

\begin{theorem}[Exponential Convergence]
If the exact solution $u$ is analytic on $\overline{\Omega}$ except at a finite set of vertices $\{v_j\}$, there exist constants $C > 0$ and $b > 0$ independent of $N$ such that the $hp$-adaptive sequence satisfies
\[
  \norm{u - u_N}_{\mathcal{E}} \le C \exp\bigl(-b N^{1/3}\bigr),
\]
where $N$ denotes the cumulative number of degrees of freedom.
\end{theorem}

\begin{proof}
The bound follows by combining geometric mesh grading toward each vertex $v_j$ with linear degree distribution $p_K \propto \text{layer}(K)$ across the graded rings, and invoking standard Legendre approximation estimates on each sub-element.
\end{proof}

\input{appendix.tex}

\bibliography{bibliography}

\end{document}
`;

const DEFAULT_APPENDIX_TEX = String.raw`\section{Appendix: Implementation Notes}
\label{sec:appendix}

For reproducibility, all polynomial basis evaluations use stable three-term Legendre recurrences:
\[
  (k+1) P_{k+1}(\xi) = (2k+1)\xi P_k(\xi) - k P_{k-1}(\xi), \qquad P_0(\xi) = 1, \quad P_1(\xi) = \xi.
\]

\subsection{Solver Configuration Parameters}
The default adaptive run utilizes the following algorithmic tolerances:
\begin{enumerate}
  \item D\"{o}rfler marking threshold $\vartheta = 0.45$ sorted by decreasing $\eta_K^2$.
  \item Conjugate gradient tolerance $\text{tol}_{\text{CG}} = 10^{-11}$ preconditioned by additive Schwarz blocks.
  \item Maximum polynomial degree cap $p_{\max} = 12$ per element.
\end{enumerate}
`;

const DEFAULT_BIB = `@book{karniadakis2005,
  author = {George Em Karniadakis and Spencer J. Sherwin},
  title = {Spectral/hp Element Methods for Computational Fluid Dynamics},
  publisher = {Oxford University Press},
  year = {2005},
  edition = {2nd}
}

@book{canuto2007,
  author = {Claudio Canuto and M. Yousuff Hussaini and Alfio Quarteroni and Thomas A. Zang},
  title = {Spectral Methods: Evolution to Complex Geometries and Applications to Fluid Dynamics},
  publisher = {Springer},
  year = {2007}
}

@book{gottlieb1977,
  author = {David Gottlieb and Steven A. Orszag},
  title = {Numerical Analysis of Spectral Methods: Theory and Applications},
  publisher = {SIAM},
  year = {1977}
}

@article{babuska1994,
  author = {Ivo Babuska and Manil Suri},
  title = {The p and h-p Versions of the Finite Element Method, Basic Principles and Properties},
  journal = {SIAM Review},
  volume = {36},
  number = {4},
  pages = {578--632},
  year = {1994}
}

@book{hesthaven2007,
  author = {Jan S. Hesthaven and Tim Warburton},
  title = {Nodal Discontinuous Galerkin Methods: Algorithms, Analysis, and Applications},
  publisher = {Springer},
  year = {2007}
}

@book{schwab1998,
  author = {Christoph Schwab},
  title = {p- and hp-Finite Element Methods: Theory and Applications in Solid and Fluid Mechanics},
  publisher = {Oxford University Press},
  year = {1998}
}

@book{deville2002,
  author = {Michel O. Deville and Paul F. Fischer and Ernest H. Mund},
  title = {High-Order Methods for Incompressible Fluid Flow},
  publisher = {Cambridge University Press},
  year = {2002}
}
`;

export function buildProjectFromTemplate(
  name: string,
  templateId: TemplateId,
  academicMode: boolean
): Project {
  const now = Date.now();
  const files: ProjectFile[] = [];
  const assets: ProjectAsset[] = [];
  const folders: string[] = [];

  if (templateId === 'blank') {
    files.push({
      id: uid('file'),
      path: 'main.tex',
      kind: 'tex',
      updatedAt: now,
      content: String.raw`\documentclass[11pt]{article}
\usepackage{amsmath,amssymb}

\title{${name}}
\author{Author Name}
\date{December 2026}

\begin{document}

\maketitle

\section{Introduction}
Begin writing your document here. Inline math like $E = mc^2$ and display equations render live in the right-hand preview pane:
\[
  \int_{-\infty}^{\infty} e^{-x^2}\, dx = \sqrt{\pi}.
\]

\section{Notes}
Add sections, lists, tables, or uploaded figures using the editor toolbar above.

\end{document}
`,
    });
    if (academicMode) {
      files.push({
        id: uid('file'),
        path: 'bibliography.bib',
        kind: 'bib',
        updatedAt: now,
        content: `@article{einstein1905,\n  author = {Albert Einstein},\n  title = {Zur Elektrodynamik bewegter Korper},\n  journal = {Annalen der Physik},\n  year = {1905},\n  volume = {322},\n  pages = {891--921}\n}\n`,
      });
    }
  } else if (templateId === 'ieee') {
    const diagram = createSampleDiagramDataUrl();
    assets.push({
      id: uid('asset'),
      path: 'diagram.png',
      mimeType: diagram.mimeType,
      dataUrl: diagram.dataUrl,
      size: diagram.size,
      updatedAt: now,
    });
    files.push(
      { id: uid('file'), path: 'main.tex', kind: 'tex', updatedAt: now, content: DEFAULT_MAIN_TEX },
      { id: uid('file'), path: 'appendix.tex', kind: 'tex', updatedAt: now, content: DEFAULT_APPENDIX_TEX },
      { id: uid('file'), path: 'bibliography.bib', kind: 'bib', updatedAt: now, content: DEFAULT_BIB }
    );
  } else if (templateId === 'lab') {
    files.push(
      {
        id: uid('file'),
        path: 'main.tex',
        kind: 'tex',
        updatedAt: now,
        content: String.raw`\documentclass[11pt]{article}
\usepackage{amsmath,amssymb}

\title{${name}: Damped Harmonic Oscillator Lab Report}
\author{Physics Experimental Group B}
\date{December 2026}

\begin{document}

\maketitle

\begin{abstract}
We measure the underdamped decay rate $\gamma$ and natural angular frequency $\omega_0$ of a torsional pendulum using optical rotary encoders across four magnetic damping currents.
\end{abstract}

\section{Theoretical Background}
The equation of motion for a damped harmonic oscillator with damping coefficient $b$ and stiffness $\kappa$ is:
\begin{equation}
  I \frac{d^2 \theta}{dt^2} + b \frac{d\theta}{dt} + \kappa \theta = 0.
\end{equation}
For $\gamma = b / (2I) < \omega_0 = \sqrt{\kappa / I}$, the solution oscillates with exponentially decaying envelope $\theta(t) = \theta_0 e^{-\gamma t} \cos(\omega_d t + \phi)$ where $\omega_d = \sqrt{\omega_0^2 - \gamma^2}$.

\section{Experimental Apparatus}
\begin{itemize}
  \item Brass rotor disk ($I = 1.42 \times 10^{-4}\ \text{kg}\cdot\text{m}^2$)
  \item Eddy-current electromagnetic brake ($0.0\text{--}1.5\ \text{A}$)
  \item 2048-PPR optical encoder sampled at $500\ \text{Hz}$
\end{itemize}

\section{Data & Measurements}
\begin{table}
  \centering
  \caption{Measured decay constant $\gamma$ and quality factor $Q$ vs. brake current.}
  \begin{tabular}{l r r r}
    \toprule
    Current (A) & $\gamma\ (\text{s}^{-1})$ & $\omega_d\ (\text{rad/s})$ & Quality Factor $Q$ \\
    \midrule
    0.00 & $0.014 \pm 0.001$ & $6.281 \pm 0.004$ & $224.3$ \\
    0.40 & $0.089 \pm 0.002$ & $6.280 \pm 0.004$ & $35.3$ \\
    0.80 & $0.342 \pm 0.005$ & $6.271 \pm 0.005$ & $9.2$ \\
    1.20 & $0.765 \pm 0.009$ & $6.234 \pm 0.006$ & $4.1$ \\
    \bottomrule
  \end{tabular}
\end{table}

\section{Discussion & Error Analysis}
Consistent with Faraday's law, the damping constant $\gamma$ scales quadratically with coil current $I_{\text{coil}}$ \cite{taylor1997}. Residual zero-current damping arises from air drag and bearing friction.

\bibliography{bibliography}

\end{document}
`,
      },
      {
        id: uid('file'),
        path: 'bibliography.bib',
        kind: 'bib',
        updatedAt: now,
        content: `@book{taylor1997,\n  author = {John R. Taylor},\n  title = {An Introduction to Error Analysis},\n  publisher = {University Science Books},\n  year = {1997},\n  edition = {2nd}\n}\n`,
      }
    );
  } else if (templateId === 'thesis') {
    folders.push('chapters');
    files.push(
      {
        id: uid('file'),
        path: 'main.tex',
        kind: 'tex',
        updatedAt: now,
        content: String.raw`\documentclass[12pt]{report}
\usepackage{amsmath,amssymb}

\title{${name}: Probabilistic Numerical Solvers for Inverse Problems}
\author{Doctoral Thesis Draft}
\date{December 2026}

\begin{document}

\maketitle

\begin{abstract}
This monograph develops structure-preserving probabilistic integrators that quantify discretization uncertainty inside Bayesian inverse PDE pipelines.
\end{abstract}

\tableofcontents

\input{chapters/chapter1.tex}
\input{chapters/chapter2.tex}

\bibliography{bibliography}

\end{document}
`,
      },
      {
        id: uid('file'),
        path: 'chapters/chapter1.tex',
        kind: 'tex',
        updatedAt: now,
        content: String.raw`\section{Chapter 1: Foundations of Probabilistic Numerics}
Classical numerical analysis treats discretization error as a deterministic worst-case bound. By contrast, probabilistic numerics places a prior Gaussian process measure over the unknown latent state $u$ \cite{hennig2022}:
\begin{equation}
  p(u \mid \mathcal{D}_N) \propto p(\mathcal{D}_N \mid u)\, p(u).
\end{equation}

\subsection{Posterior Contraction}
Under Sobolev smoothness $u \in H^s(\Omega)$, the posterior variance contracts at rate $\mathcal{O}(h^{2s})$.
`,
      },
      {
        id: uid('file'),
        path: 'chapters/chapter2.tex',
        kind: 'tex',
        updatedAt: now,
        content: String.raw`\section{Chapter 2: Posterior Calibration in Inverse Transport}
Let $\mathcal{G}: \Theta \to \R^m$ denote the parameter-to-observable forward map. Substituting the randomized solver posterior into the likelihood yields an uncertainty-aware MCMC acceptance ratio:
\[
  \alpha(\theta, \theta') = \min\!\left(1, \frac{\hat{\pi}(\theta' \mid y)\, q(\theta \mid \theta')}{\hat{\pi}(\theta \mid y)\, q(\theta' \mid \theta)}\right).
\]
`,
      },
      {
        id: uid('file'),
        path: 'bibliography.bib',
        kind: 'bib',
        updatedAt: now,
        content: `@book{hennig2022,\n  author = {Philipp Hennig and Michael A. Osborne and Hans P. Kersting},\n  title = {Probabilistic Numerics: Computation as Machine Learning},\n  publisher = {Cambridge University Press},\n  year = {2022}\n}\n`,
      }
    );
  } else if (templateId === 'beamer') {
    files.push(
      {
        id: uid('file'),
        path: 'main.tex',
        kind: 'tex',
        updatedAt: now,
        content: String.raw`\documentclass{beamer}
\usepackage{amsmath,amssymb}

\title{${name}}
\author{Research Seminar Presentation}
\date{December 2026}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Motivation & Problem Statement}
  Why do standard solvers stall on stiff multi-scale systems?
  \begin{itemize}
    \item Condition numbers scale as $\kappa(A) = \mathcal{O}(h^{-2})$
    \item High-frequency modes require fine spatial grids
    \item Implicit time-stepping couples global degrees of freedom
  \end{itemize}
\end{frame}

\begin{frame}{Spectral Preconditioning Operator}
  Consider the symmetric positive-definite system $A x = b$ preconditioned by $M^{-1}$:
  \begin{equation}
    M^{-1} A x = M^{-1} b, \qquad \kappa(M^{-1} A) \le C \log^2(p).
  \end{equation}
  Key advantages:
  \begin{enumerate}
    \item Logarithmic conditioning growth with polynomial degree $p$
    \item Embarrassingly parallel local patch solves
  \end{enumerate}
\end{frame}

\begin{frame}{Benchmark Summary}
  \begin{table}
    \centering
    \begin{tabular}{l r r}
      \toprule
      Preconditioner & Iterations & Time (ms) \\
      \midrule
      Jacobi Diagonal & 412 & 84.2 \\
      Additive Schwarz & 29 & 16.5 \\
      \bottomrule
    \end{tabular}
  \end{table}
\end{frame}

\end{document}
`,
      },
      {
        id: uid('file'),
        path: 'bibliography.bib',
        kind: 'bib',
        updatedAt: now,
        content: '',
      }
    );
  }

  return {
    id: uid('proj'),
    name,
    academicMode,
    activeFilePath: 'main.tex',
    openTabPaths: files.slice(0, 3).map((f) => f.path),
    files,
    assets,
    folders,
    notes: `# ${name} — Scratchpad\n\n- Verify equation numbering across sections\n- Review Table 1 benchmarks before PDF export`,
    createdAt: now,
    updatedAt: now,
  };
}

export function createInitialSampleProject(): Project {
  return buildProjectFromTemplate('Adaptive Spectral Solver', 'ieee', true);
}
