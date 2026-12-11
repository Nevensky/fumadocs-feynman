// Example blocks, used by the tests, the gallery and the Examples pages of the docs (docs/scripts/gen-pages.mjs).
export const EXAMPLES = [
  // ---------------- vocabulary ----------------
  { group: 'Vocabulary', id: 'styles', title: 'Line styles',
    note: 'Built-in styles. `dressed` turns a style into its dressed form: double for fermion, scalar and plain lines, the screened line for coulomb, and heavy for phonon, photon, field, gluon and boson. Screened, ghost and impurity lines have no dressed form.',
    source: `(0,0) -> (2.2,0) fermion "fermion"
(3.2,0) -> (5.4,0) fermion2 "fermion2"
(0,-1) -- (2.2,-1) phonon "phonon"
(3.2,-1) -- (5.4,-1) phonon2 "phonon2"
(0,-2) -- (2.2,-2) photon "photon"
(3.2,-2) -- (5.4,-2) photon2 "photon2"
(0,-3) -- (2.2,-3) coulomb "coulomb"
(3.2,-3) -- (5.4,-3) screened "screened"
(0,-4) -- (2.2,-4) field "field"
(3.2,-4) -- (5.4,-4) gluon "gluon"
(0,-5) -- (2.2,-5) scalar "scalar"
(3.2,-5) -> (5.4,-5) ghost "ghost"` },
  { group: 'Vocabulary', id: 'shapes', title: 'Vertex shapes',
    note: 'Lines stop at the edge of disks, blobs and boxes on their own.',
    source: `a at (0, 0) dot "dot"
b at (1.1, 0) current "current"
c at (2.2, 0) disk "disk"
d at (3.3, 0) hatched "hatched"
e at (4.4, 0) open "open"
f at (5.5, 0) cross "cross"
g at (0.4, -1.5) blob label="\\Sigma"
h at (2, -1.5) bubble label="\\chi"
i at (3.6, -1.5) box label="\\Gamma"
j at (5.2, -1.5) triangle label="\\Lambda" dir=left
k at (0, -3) charge "charge"
l at (1.1, -3) eph "eph"
m at (2.2, -3) dipole "dipole"
n at (3.3, -3) spin "spin"
o at (4.8, -3) lens label="\\chi" dir=right` },
  { group: 'Vocabulary', id: 'labelled-vertices', title: 'Vertices with their matrix elements',
    note: 'Any vertex can be labelled once it exists, a template’s too: write its name, then a label and where it goes (pos=), a shape or a colour. A template calls the vertex where its particle, or here its external line, comes in `in`, and the one where it goes out `out`; the template reference lists the vertices of each template, and the By hand tab and grid show them. Charge vertices carry ρ, current vertices j; eph, dipole and spin are the other couplings: eph in a pale yellow of its own, dipole and spin in their particle’s hue.',
    source: `bubble vertex=charge ext=coulomb extLabel=v
in "\\rho_{n\\mathbf{k},m\\mathbf{k}+\\mathbf{q}}(\\mathbf{G})" pos=sw
out "\\rho^*_{n\\mathbf{k},m\\mathbf{k}+\\mathbf{q}}(\\mathbf{G}')" pos=se
| bubble vertex=current ext=photon extLabel=D
in "j_{n\\mathbf{k},m\\mathbf{k}+\\mathbf{q}}(\\mathbf{G})" pos=sw
out "j^*_{n\\mathbf{k},m\\mathbf{k}+\\mathbf{q}}(\\mathbf{G}')" pos=se` },
  { group: 'Vocabulary', id: 'grid', title: 'Drafting grid',
    note: 'A line that says grid draws the unit grid and the name of every vertex. Positions are (x, y) in units of 40 px, y up; the main line sits on y = 0, where an equation sets = and +. Delete the line when the diagram is done.',
    source: `grid
a at (0, 0) disk; b at (2.8, 0) disk
leg a left; leg b right
a -> b fermion dressed "G" below
a -- b phonon dressed bulge=1.2 above "F"` },

  // ---------------- self-energies ----------------
  { group: 'Self-energies', id: 'fm-hand', title: 'Fan–Migdal, written by hand',
    note: 'The electron comes in on the left and leaves on the right: time runs from left to right, as in every example. Screened vertices are grey disks. below and above name sides of the page, whatever order the ends are written in; bulge=1.2 is the height of the arc in units.',
    source: `a at (0, 0) disk; b at (2.8, 0) disk
leg a left; leg b right
a -> b fermion dressed "G" below
a -- b phonon dressed bulge=1.2 above "F"` },
  { group: 'Self-energies', id: 'dw-hand', title: 'Debye–Waller, written by hand',
    note: 'On a loop, above and below say where it goes; size= is its diameter in units.',
    source: `v at (0, 0) hatched "g^{DW}" pos=below
leg v left 0.7; leg v right 0.7
v -- v phonon dressed loop above size=1.2 "F"` },
  { group: 'Self-energies', id: 'rainbow-hand', title: 'Rainbow, written by hand',
    note: 'A chain draws three electron lines at once; the outer phonon rises 1.4 units, the inner one is a half circle.',
    source: `v0 at (0, 0); v1 at (1.15, 0); v2 at (2.3, 0); v3 at (3.45, 0)
leg v0 left 0.55; leg v3 right 0.55
v0 -> v1 -> v2 -> v3 fermion
v0 -- v3 phonon bulge=1.4 above
v1 -- v2 phonon arc above` },
  { group: 'Self-energies', id: 'sigma-ep', title: 'Σ^ep = Fan–Migdal + Debye–Waller',
    note: 'Templates are terms of an equation: a line that starts with = or + begins the next term.',
    source: `sigma label="\\Sigma^{ep}"
= fan-migdal dressed vertex=disk
+ debye-waller dressed` },
  { group: 'Self-energies', id: 'gw', title: 'Hartree, Fock and GW',
    note: 'A line that starts with | sets the next diagram beside the last, with no operator.',
    source: `hartree
caption "Hartree"
| fock
caption "Fock"
| gw
caption "GW"` },
  { group: 'Self-energies', id: 'migdal', title: 'Second order: rainbow and crossed',
    note: 'Migdal’s theorem: the crossed diagram is smaller by a factor √(m/M).',
    source: `sigma2 rainbow
caption "rainbow (non-crossing)"
| sigma2 crossed
caption "crossed (vertex correction)"` },
  { group: 'Self-energies', id: 'standing', title: 'Fock and GW, standing up',
    note: 'vertical stands a self-energy up: the interaction runs straight from the lower vertex to the upper one, and the electron arcs round on the right, in at the bottom from the left and out at the top to the right, so that time still runs from left to right (dir=left reverses it). The interaction carries no arrow, as a phonon or a photon line carries none: mom= draws the momentum it carries as an arrow beside it, down towards the vertex where the electron enters, the way q runs when the inner electron carries k+q; standing up, it also lengthens the interaction a little, to give the arrow room.',
    source: `fock vertical legLabel="n\\mathbf{k}" G="m,\\mathbf{k}+\\mathbf{q}" v="v(\\mathbf{q})" mom="\\mathbf{q}"
| gw vertical legLabel="n\\mathbf{k}" mom="\\mathbf{q}"` },
  { group: 'Self-energies', id: 'momentum', title: 'The momentum through the interaction',
    note: 'mom= puts the momentum beside the interaction, as an arrow that points towards the vertex where the electron enters: the way q runs when the inner electron carries k+q, as in Σ(k) = i Σ_q v(q) G(k+q). momdir=back turns it round, for k−q. Around an inner diagram both pieces carry it, and momtop= labels the upper one. The arrow sits inside, opposite the label, where a short momentum such as q fits; momside=out puts it outside, for a longer one such as Q+G′∥, and the label makes way. By hand, a line\u2019s arrow runs from its first end to its second: the interaction is written from `in`, so the arrow towards `in` reads momdir=back there.',
    source: `fock legLabel="\\mathbf{k}" G="\\mathbf{k}+\\mathbf{q}" mom="\\mathbf{q}"
caption "inner line \\mathbf{k}+\\mathbf{q}"
| fock legLabel="\\mathbf{k}" G="\\mathbf{k}-\\mathbf{q}" mom="\\mathbf{q}" momdir=back
caption "inner line \\mathbf{k}−\\mathbf{q}: momdir=back"
| fock vertical inner=chi mom="\\mathbf{Q}" momtop="\\mathbf{Q}+\\mathbf{G}'_\\parallel" momside=out
caption "momtop=, momside=out"` },
  { group: 'Self-energies', id: 'screened-exchange', title: 'The correlation self-energy: a response function inside the interaction',
    note: 'inner=chi splits the interaction around a response function χ, so that it reads v χ v = W − v, the correlation part of the screened interaction (with the plain Fock diagram it makes GW). Its points are c and d, the lens is X; here every point carries its plane-wave label.',
    source: `fock vertical inner=chi legLabel="n,\\mathbf{K}" G="m,\\mathbf{K}+\\mathbf{Q}" v="v(\\mathbf{Q})" vtop="v(\\mathbf{Q}+\\mathbf{G}'_\\parallel)" chi="\\chi(\\omega-E_{m\\mathbf{K}+\\mathbf{Q}})"
in "G_z" pos=below
c "G_{z1}" pos=right
d "G_{z2}" pos=right
out "G'_z" pos=above` },
  { group: 'Self-energies', id: 'rpa-exchange', title: 'A polarization bubble inside, and a ladder inside that',
    note: 'inner=bubble puts the polarization bubble itself into the interaction, two electron lines from c to d: the first term of the RPA screening. ladder= adds W rungs inside it, the electron–hole attraction that excitons come from.',
    source: `fock vertical inner=bubble
| fock vertical inner=bubble ladder=2 rungLabel=W` },
  { group: 'Self-energies', id: 'inner-lying', title: 'A diagram inside the interaction, lying down',
    note: 'inner= works lying down too: the interaction rises from in, crosses the top through the inner diagram and comes down to out, each piece a quarter turn, and the diagram is as wide as that takes. Both pieces carry the momentum arrow. In Fan–Migdal the inner diagram is the phonon self-energy Π, here an electron–hole bubble with a rung across it, and the phonon pieces stay F⁰ around it.',
    source: `fock inner=chi G="m,\\mathbf{k}+\\mathbf{q}" mom="\\mathbf{q}"
| fan-migdal inner=bubble ladder=1 rungLabel=W` },
  { group: 'Self-energies', id: 'hartree-fock', title: 'Hartree and Fock, their points labelled',
    note: 'The Hartree tadpole and the Fock exchange with the points r and r′ written on their vertices. Standing up, the electron comes in at r′, at the bottom, and leaves at r, at the top.',
    source: `hartree G="-iG(\\mathbf{r}';\\mathbf{r}',0^+)" legLabel=n
a "\\mathbf{r}" pos=below
b "\\mathbf{r}'" pos=sw
caption "H"
+ fock vertical G=m legLabel=n
in "\\mathbf{r}'" pos=below
out "\\mathbf{r}" pos=above
caption "F"` },

  // ---------------- Hedin's expansion and GT ----------------
  { group: 'Hedin’s expansion and GT', id: 'hedin3', title: 'Hedin’s self-energy to third order in W',
    note: 'Müller, Blügel and Friedrich, PRB 100, 045130 (2019), Fig. 1. First row: GW; the second-order screened exchange (the first vertex correction, also called G3W2); the two direct third-order diagrams, a particle–hole and a particle–particle ladder closed by G: the lowest terms of the two T-matrix self-energies beyond Hartree and GW (their one- and two-rung terms, the tadpole and the second-order direct diagram, are already there, which is why the paper’s T starts at third order; its GT keeps the particle–hole one, with opposite spins on its rails). Second row: the four third-order exchange diagrams. G and W are the full propagators, so the lines are double: the expansion is in G and W, which is why no diagram carries a self-energy insertion (no rainbow). arcs numbers the vertices from the left and puts each W above or below the line. The paper runs the electron from right to left; here time runs from left to right, so each diagram is the mirror image of the paper’s, in the same place. A line that starts with `\\\\` begins a new row, as in TeX.',
    source: `gw G="" W=""
| arcs above="13 24" dressed
| gt ladder spin=false dressed
| gt ladder pp spin=false dressed
\\\\ arcs above="26 35" below="14" dressed
| arcs above="13 46" below="25" dressed
| arcs above="15 24" below="36" dressed
| arcs above="14 36" below="25" dressed` },
  { group: 'Hedin’s expansion and GT', id: 'gt-gw', title: 'GT drawn like GW: the magnon in place of the plasmon',
    note: 'Fig. 2 of the same paper, mirrored so that time runs from left to right. W carries plasmons (and electron–hole pairs); the T matrix, a ladder of W between an electron and a hole of opposite spin, carries magnons (spin waves and Stoner excitations). Read as in GW, with T as the boson, the electron that emits one flips its spin (↓ on the base line) and flips back when it absorbs it; following the arrows, the ↑ line runs on along the outer rail and the ↓ base line closes a loop with the inner rail. Single lines: the paper evaluates GT with the Kohn–Sham G.',
    source: `gw dressed=false G="\\uparrow"
| gt n=5 label="GT"` },
  { group: 'Hedin’s expansion and GT', id: 'gt-bse', title: 'The T matrix in the ladder approximation',
    note: 'Fig. 3, mirrored so that time runs from left to right: T starts at third order in W, T = WKWKW + WKT with K(12,34) = iG(13)G(42) the free electron–hole pair, and GT closes it with the G from 4 back to 2, Σ(13) = −i T(12,34) G(24). (The paper’s Eq. 1 prints G(42); with its K the line that closes the loop is G(24), as its Fig. 3 draws.) Lines joined only by W carry opposite spins. The violet box is the T matrix.',
    source: 'gt-bse' },
  { group: 'Hedin’s expansion and GT', id: 'gt-forms', title: 'GT as a box and as a ladder; the particle–particle T matrix',
    note: 'form = arch (the default), box or ladder. For a particle–particle T matrix (pp) the two rails run the same way, and the line that closes it runs against both: a hole when the pair is two electrons, an electron when it is two holes. A pp T matrix carries no magnon.',
    source: `gt box
| gt ladder
| gt pp` },

  // ---------------- Dyson equations ----------------
  { group: 'Dyson equations', id: 'dyson-g', title: 'Electron', source: 'dyson' },
  { group: 'Dyson equations', id: 'dyson-f', title: 'Phonon', source: 'dyson style=phonon full=F bare="F^0" self="\\Pi^{ph}"' },
  { group: 'Dyson equations', id: 'dyson-d', title: 'Photon: polaritons', source: 'dyson style=photon full=D bare="D^0" self="\\Pi" color=electron' },
  { group: 'Dyson equations', id: 'rpa-series', title: 'Screening: W as an RPA series',
    source: `propagator style=coulomb dressed label=W
= propagator style=coulomb label=v
+ rpa n=1 extLabel=v
+ rpa n=2 extLabel=v
+ ...` },

  // ---------------- bubbles and excitons ----------------
  { group: 'Bubbles and excitons', id: 'bubble-phonon', title: 'Phonon self-energy (bare and screened vertex)',
    source: 'bubble ext=phonon left=dot right=disk dressed top=G bottom=G' },
  { group: 'Bubbles and excitons', id: 'exciton-current', title: 'Exciton: current vertices, photon propagator D',
    note: 'A bubble with a ladder of screened interactions inside; teal dots are current vertices.',
    source: 'exciton n=3' },
  { group: 'Bubbles and excitons', id: 'exciton-charge', title: 'Exciton: charge vertices, screened Coulomb',
    source: 'exciton n=3 charge extLabel="W^T"' },
  { group: 'Bubbles and excitons', id: 'exciton-chain', title: 'RPA chain of ladder bubbles (exchange v̄)',
    source: 'exciton charge n=2 bubbles=2 link=coulomb linkLabel="\\bar{v}" ext=coulomb extLabel=v' },
  { group: 'Bubbles and excitons', id: 'rpa', title: 'Plain RPA chain', source: 'rpa n=3' },

  // ---------------- trions and biexcitons ----------------
  { group: 'Trions and biexcitons', id: 'ladders-n', title: 'Exciton, trion, biexciton: ladders of two, three and four lines',
    note: 'The exciton is a bound state of the two-line ladder, the screened direct part (W) of the Bethe–Salpeter kernel; its exchange part v̄, in which the pair annihilates into a bare Coulomb line, is not drawn. A trion adds a third line, a biexciton a fourth. The rungs (W) now join every pair of lines, not only neighbours: a rung that skips a line passes over it, and the gap shows it. Arrows run with the electrons and against the holes, so one W serves for all pairs: e–h attracts, e–e and h–h repel.',
    source: `nbody
caption "exciton"
| trion
caption "trion X^{−}"
| biexciton
caption "biexciton"` },
  { group: 'Trions and biexcitons', id: 'trions', title: 'Negative and positive trions',
    note: 'rungs lists the columns left to right as pairs of lines, counted from the top: 13 joins the two electrons (or the two holes) over the line between them. Not drawn: exchange. Two identical particles (same spin and valley) also need the same ladders with the outgoing ends of their two lines swapped, each with a minus sign; and an electron–hole pair that can annihilate (its electron has the spin of the missing one) also has the exciton’s exchange term v̄. Which exchange terms a trion has depends on its spins and valleys, and they, electron–hole and electron–electron together, set its fine structure.',
    source: `trion
caption "X^{−} = e h e"
| trion positive
caption "X^{+} = h e h"` },
  { group: 'Trions and biexcitons', id: 'biexciton', title: 'Biexciton: two electrons and two holes, every pair interacting',
    note: '12+34 puts two rungs in one column. Rungs 12 and 34 bind each exciton. Between the excitons, 13 and 24 (electron–electron, hole–hole) repel and 23 and 14 attract; at first order they nearly cancel. Summed to all orders, with each electron also correlating with the other hole, they bind the two excitons, as in H₂, when the two electrons (and the two holes) are not in the same spin and valley state: a spin singlet within one valley, or two different valleys whatever the spins. For two electrons of the same spin and valley the exchange diagrams, not drawn, give Pauli repulsion instead.',
    source: 'biexciton' },
  { group: 'Trions and biexcitons', id: 'nbody', title: 'Your own: an exciton scattering off an electron',
    note: 'nbody takes any lines (e or h, from the top) and any rungs. Here an exciton (lines 1 and 2) meets the electron on line 3, which attracts its hole (23) and repels its electron (13), and goes on.',
    source: 'nbody lines="e h e" rungs="12 12 23 13 12 12"' },

  // ---------------- two-particle ----------------
  { group: 'Two-particle', id: 'ladder-ph', title: 'Particle–hole ladder', source: 'ladder n=4 top=G bottom=G' },
  { group: 'Two-particle', id: 'ladder-pp', title: 'Particle–particle ladder with phonons', source: 'ladder n=3 pp rung=phonon rungLabel=F' },
  { group: 'Two-particle', id: 'crossed', title: 'Maximally crossed (Cooperon)', source: 'crossed n=4' },
  { group: 'Two-particle', id: 'bse', title: 'Bethe–Salpeter equation', source: 'bse' },
  { group: 'Two-particle', id: 'tmatrix', title: 'T-matrix', source: 'tmatrix' },
  { group: 'Two-particle', id: 'parquet', title: 'Parquet decomposition', source: 'parquet' },

  // ---------------- vertex corrections ----------------
  { group: 'Vertex corrections', id: 'vertex', title: 'First order: a phonon or W across the vertex',
    note: 'Left, the electron–photon vertex dressed by a phonon; right, the Coulomb vertex dressed by W. Migdal’s theorem, which makes phonon vertex corrections small, holds at large momentum transfer (v_F q ≫ ω); a photon brings q ≈ 0, where it fails. There the Ward identity fixes the charge vertex, Γ = 1 + λ, as large as the self-energy’s renormalization, but not the current vertex a photon couples to: its phonon correction carries the cosine of the scattering angle, vanishes for isotropic coupling, and in transport turns the quasiparticle lifetime into the transport one.',
    source: `vertex-correction ext=photon rung=phonon rungLabel=F
| vertex-correction ext=coulomb rung=screened rungLabel=W` },
  { group: 'Vertex corrections', id: 'vertex2', title: 'Second order, both W across the vertex: ladder and crossed',
    note: 'n sets the number of interactions across the vertex; crossed crosses them. Hedin’s vertex has two more second-order diagrams of this kind, in which one W crosses the vertex and the other sits on one leg, crossing it; put into Σ = iGWΓ, the four give the four third-order exchange diagrams of Hedin’s expansion.',
    source: `vertex-correction n=2 ext=screened rung=screened rungLabel=W
caption "ladder"
| vertex-correction n=2 crossed ext=screened rung=screened
caption "crossed"` },
  { group: 'Vertex corrections', id: 'hedin-vertex', title: 'Hedin’s vertex: Γ = 1 + (δΣ/δG) GGΓ',
    note: 'The Bethe–Salpeter equation for the vertex function. With Σ = iGW, δΣ/δG = iW + iG δW/δG. Dropping δW/δG leaves Γ = 1 + iWGGΓ, whose first iteration is the first-order correction above; the δW/δG term is where the direct (closed-ladder) diagrams of Hedin’s expansion come from.',
    source: 'hedin-vertex' },
  { group: 'Vertex corrections', id: 'gw-gamma', title: 'The vertex in Σ and P: Σ = iGWΓ, P = −iGGΓ',
    note: 'gamma= on gw and bubble closes the diagram with Hedin’s vertex instead of a bare one; Γ = 1 gives back GW and the RPA bubble. In Σ(12) = i G(13) W(1⁺4) Γ(32;4) the electron enters through Γ and leaves at the bare vertex.',
    source: `gw gamma="\\Gamma"
caption "\\Sigma = iGW\\Gamma"
| bubble gamma="\\Gamma" top=G bottom=G dressed ext=screened
caption "P = −iGG\\Gamma"` },
  { group: 'Vertex corrections', id: 'gw-gamma-standing', title: 'Σ = iGWΓ standing up',
    note: 'With vertical, GWΓ stands up as the other self-energies do: Γ at the foot, where the electron comes in, W straight up from its tip to out, and the electron arcing up the right. dir=left mirrors it, so that Γ stays where the electron enters.',
    source: `gw vertical gamma="\\Gamma" legLabel="n\\mathbf{k}"
| gw vertical gamma="\\Gamma" dir=left` },

  // ---------------- particle physics ----------------
  { group: 'Particle physics', id: 'pp-s-channel', title: 'e⁻e⁺ → μ⁻μ⁺ through a photon or a Z',
    note: 'Time runs left to right. The electron comes in with its arrow towards the vertex, the positron with its arrow pointing back out, and the muon pair leaves the same way. prop= sets the line in the middle.',
    source: `s-channel
caption "photon"
| s-channel prop=boson label="Z^0"
caption "Z boson"` },
  { group: 'Particle physics', id: 'pp-moller', title: 'Møller scattering: the t and u channels',
    note: 'Two electrons exchange a photon. The outgoing electrons cannot be told apart, so the u-channel diagram, with the two swapped, comes with a relative minus sign.',
    source: `t-channel in2="e^-" out2="e^-"
- u-channel` },
  { group: 'Particle physics', id: 'pp-bhabha', title: 'Bhabha scattering: the t and s channels',
    note: 'anti makes the lower line of the t-channel diagram a positron, its arrows running right to left.',
    source: `t-channel anti in2="e^+" out2="e^+"
- s-channel out1="e^-" out2="e^+"` },
  { group: 'Particle physics', id: 'pp-compton', title: 'Compton scattering',
    note: 'The electron absorbs the photon and then emits one, or, crossed, emits first. The two photons then cross over the electron line.',
    source: `compton
+ compton crossed` },
  { group: 'Particle physics', id: 'pp-annihilation', title: 'Pair annihilation into two photons',
    note: 'The electron line runs from the incoming electron to the incoming positron, giving off a photon at each vertex. crossed swaps the photons.',
    source: `annihilation
+ annihilation crossed` },
  { group: 'Particle physics', id: 'pp-qed-loops', title: 'The QED loops at one loop',
    note: 'These come from the many-body templates with a photon in place of the phonon or the Coulomb line: the electron self-energy, the vacuum polarisation and the vertex correction.',
    source: `fan-migdal phonon=photon G="e^-" F="\\gamma"
caption "electron self-energy"
| bubble ext=photon top="e^-" bottom="e^+"
caption "vacuum polarisation"
| vertex-correction ext=photon rung=photon
caption "vertex correction"` },
  { group: 'Particle physics', id: 'pp-gluon-loops', title: 'The gluon self-energy: gluon, ghost and quark loops',
    note: 'bubble with line=gluon, line=ghost or line=fermion. The ghost loop carries arrows, as ghosts are fermions.',
    source: `bubble ext=gluon line=gluon
+ bubble ext=gluon line=ghost
+ bubble ext=gluon line=fermion top=q bottom="\\bar{q}"` },
  { group: 'Particle physics', id: 'pp-triangle', title: 'Triangle loops: H → γγ and gluon fusion',
    note: 'The Higgs boson decays to two photons through a loop of top quarks. fusion turns the triangle round: two gluons come in and make the Higgs.',
    source: `triangle-loop
caption "H \\to \\gamma\\gamma"
| triangle-loop fusion legs=gluon top=g bottom=g
caption "gg \\to H"` },
  { group: 'Particle physics', id: 'pp-box', title: 'Light-by-light scattering',
    note: 'Four photons on a loop of four electron propagators: γγ → γγ, which classical electrodynamics forbids.',
    source: `box-loop loopLabel="e^-"` },

  // ---------------- changing templates ----------------
  { group: 'Changing templates', id: 'change-photon', title: 'A photon in place of the phonon: Σ = iGD',
    note: 'After a template, a statement that starts with the name of one of its lines changes that line, with the words any line takes: `F photon "D"` makes F, the phonon of fan-migdal, a photon labelled D. The line keeps its ends, its arc and what else the template gave it, dressed included, so the photon is heavy: the full propagator D. Vertices change the same way: `in` and `out` become current vertices, where the photon couples to the electron’s current. The template reference lists the lines of each template’s example, grid writes their names on the diagram, and By hand writes each line with its name=.',
    source: `fan-migdal dressed
F photon "D"
in current; out current` },
  { group: 'Changing templates', id: 'change-legs', title: 'Each leg its own label: an exchange self-energy off the diagonal',
    note: 'legLabel= gives both legs one label. By their names, in-leg and out-leg take one each, and a label given without a place goes where legLabel= would put it, below the leg. The electron enters in band n and leaves in band m, both at k, and passes through band n′ at k+q: an element of the exchange self-energy that lies off the diagonal when m ≠ n. G= and v=, fock’s own options, label the lines of those names.',
    source: `fock G="n'\\mathbf{k}+\\mathbf{q}" v="v(\\mathbf{q})"
in-leg "n\\mathbf{k}"
out-leg "m\\mathbf{k}"` },
  { group: 'Changing templates', id: 'change-exciton', title: 'One rung a phonon: an exciton screened by phonons',
    note: 'Lines that a count sets are numbered from 1, left to right: the rungs of exciton n=3 are W1, W2 and W3, and `W2 phonon "F"` makes the middle one a phonon, where rung= would change all three. The rung’s ends, t0_2 and u0_2 (grid and the By hand tab show their names), become electron–phonon vertices. In a polar crystal the electron and the hole also interact by exchanging phonons: a term of the Bethe–Salpeter kernel beside W, which screens their attraction further and lowers the binding energy of the exciton.',
    source: `exciton n=3
W2 phonon "F"
t0_2 eph; u0_2 eph` },
  { group: 'Changing templates', id: 'change-ladder', title: 'Every rung a phonon: the Cooper channel',
    note: 'A name without its number changes every line it numbers: W is W1, W2 and W3, the rungs, and W1 alone is the first, which carries the label. Made phonons, the rungs keep their names, which say where a line is, not how it looks. The picture is that of `ladder n=3 pp rung=phonon rungLabel=F`, written with the words of a line instead of the template’s options. The ladder sums the phonons two electrons exchange, to all orders: as the phonons attract the electrons near the Fermi surface, it diverges at the critical temperature, the Cooper instability of BCS theory.',
    source: `ladder n=3 pp
W phonon
W1 "F"` },
  { group: 'Changing templates', id: 'change-sigma2', title: 'Every line labelled in the template statement: the crossed diagram',
    note: 'In the template statement, an option named like one of its lines sets that line’s label, as the statement `NAME "…"` after it would. G1, G2 and G3 are the pieces of the electron line, from the left, and F13 and F24 the phonons, named by the vertices they join, counted from 1 at the left. The phonon q joins the first vertex to the third, and q′ the second to the fourth, so the third piece carries k+q′; in the rainbow, where q′ joins the second vertex to the third, it carries k+q again. unit 50 draws the diagram at 50 px a unit, to give the labels room, and `G below` puts the labels of G1, G2 and G3 under the line, clear of the arcs.',
    source: `unit 50
sigma2 crossed in-leg="\\mathbf{k}" G1="\\mathbf{k}+\\mathbf{q}" G2="\\mathbf{k}+\\mathbf{q}+\\mathbf{q}'" G3="\\mathbf{k}+\\mathbf{q}'" out-leg="\\mathbf{k}" F13="\\mathbf{q}" F24="\\mathbf{q}'"
G below` },
  { group: 'Changing templates', id: 'change-amputated', title: 'An amputated self-energy: the legs left out',
    note: '`none` leaves a line out: here both legs of gw, so that Σ = iGW is amputated, as it enters Dyson’s equation G = G⁰ + G⁰ΣG, where G⁰ and G take the place of the legs. A statement that gives the line a style brings it back, as `in-leg fermion` would, and the By hand tab does not write the lines left out.',
    source: `gw
in-leg none; out-leg none` },

  // ---------------- hand-written ----------------
  { group: 'Written by hand', id: 'hedin-baym', title: 'Hedin–Baym: W = Wᵉ + Wᵉ χⁱᵒⁿ Wᵉ',
    source: `(0, 0) -- (1.8, 0) screened "W" above
= (0, 0) -- (1.8, 0) screened "W^{e}" above
+ p3 at (1.5, 0); p4 at (3.3, 0)
  (0, 0) -- p3 screened "W^{e}" above
  p3 -- p4 phonon dressed "\\chi^{ion}" above
  p4 -- (4.8, 0) screened "W^{e}" above` },
  { group: 'Written by hand', id: 'vertex-k', title: 'Electron–phonon vertex with crystal momenta',
    note: 'A vertical line has no above or below: side=right counts along the written direction, here upwards, so it is the page\u2019s right.',
    source: `v at (0, 0)
(-1.5, 0) -> v fermion "n\\mathbf{k}" above
v -> (1.5, 0) fermion "m\\,\\mathbf{k}+\\mathbf{q}" above
(0, -1.3) -- v phonon "\\mathbf{q}\\nu" side=right mom="\\mathbf{q}"` },
  { group: 'Written by hand', id: 'indirect', title: 'Phonon-assisted absorption',
    source: `a at (0, 0); b at (1.6, 0)
leg a left 1 fermion in "n\\mathbf{k}" below
a -> b fermion "n'\\mathbf{k}" below
leg b right 1 fermion out "m\\,\\mathbf{k}+\\mathbf{q}" below
(-0.7, 1.1) -- a photon "\\hbar\\omega"
b -- (2.3, 1.1) phonon "\\mathbf{q}\\nu"` },
  { group: 'Written by hand', id: 'qed', title: 'Other fields: e⁺e⁻ → μ⁺μ⁻ and a gluon',
    source: `a at (0, 0); b at (2, 0)
(-1, 0.9) -> a fermion "e^-" above
a -> (-1, -0.9) fermion "e^+" below
a -- b photon "\\gamma" above
b -> (3, 0.9) fermion "\\mu^-" above
(3, -0.9) -> b fermion "\\mu^+" below
| (0, 0) -- (2, 0) gluon "g" above` },
  { group: 'Written by hand', id: 'custom-style', title: 'Your own notation',
    note: 'style names how a line looks, once; the remark plugin also takes styles for the whole site. Where a line goes stays on the line.',
    source: `style D = photon
style F = phonon dressed
a at (0, 0) current; b at (2.4, 0) current
leg a left D; leg b right D
a -> b fermion dressed bulge=1.1 above "G"
b -> a fermion dressed bulge=1.1 below "G"
a -- b F "F"` }
];
