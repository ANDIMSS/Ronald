// ─── FIREBASE CONFIG ──────────────────────────────────────────────────────────
// firebaseConfig é carregado de ./firebase-config.js
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
// ─────────────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
    // --- SELETORES GLOBAIS ---
    const cartIcon = document.querySelector(".cart-icon"),
        cartSidebar = document.querySelector(".cart-sidebar"),
        cartOverlay = document.querySelector(".cart-overlay"),
        closeCartBtn = document.querySelector(".close-cart-btn"),
        cartBody = document.querySelector(".cart-body"),
        cartBadge = document.querySelector(".cart-badge");
    const deliveryToggleBtns = document.querySelectorAll(".delivery-btn");
    const deliveryOptionBtn = document.querySelector('.delivery-btn[data-option="delivery"]');
    const deliveryIndisponivelAviso = document.getElementById("delivery-indisponivel-aviso");
    const deliveryForm = document.getElementById("delivery-form-container"),
        pickupForm = document.getElementById("pickup-form-container");

    // Aplica o tipo de entrega (delivery/pickup) nos botões e nos formulários.
    // Fica em função à parte pra poder ser chamada tanto pelo clique do
    // cliente quanto automaticamente quando a entrega deixa de ser possível.
    const aplicarTipoEntrega = (tipo) => {
        tipoEntrega = tipo;
        deliveryToggleBtns.forEach((b) => {
            const ativo = b.dataset.option === tipo;
            b.classList.toggle("active", ativo);
            b.setAttribute("aria-selected", String(ativo));
        });
        if (tipo === "delivery") {
            deliveryForm.style.display = "block";
            pickupForm.style.display = "none";
        } else {
            deliveryForm.style.display = "none";
            pickupForm.style.display = "block";
        }
    };
    const trocoContainer = document.getElementById("troco-container");
    const couponInput = document.getElementById("coupon-input"),
        applyCouponBtn = document.getElementById("apply-coupon-btn"),
        couponFeedback = document.getElementById("coupon-feedback");
    const subtotalElem = document.getElementById("cart-subtotal"),
        cartDiscountElem = document.getElementById("cart-discount"),
        discountLineElem = document.querySelector(".discount-line"),
        totalElem = document.getElementById("cart-total");
    const finishOrderBtn = document.getElementById("finish-order-btn");
    // Seletores da barra inferior
    const viewCartBanner = document.querySelector(".view-cart-banner");
    const bannerTotalElem = document.getElementById("banner-total");
    const viewCartBannerBtn = document.querySelector(".view-cart-banner-btn");

    // Seletores para o sistema de filtro
    const categoriesBar = document.getElementById("categories-bar");
    const searchInput = document.querySelector(".search-input");
    const themeToggleBtn = document.getElementById("theme-toggle-btn");
    const favoritesToggleBtn = document.getElementById("favorites-toggle-btn");

    // --- TEMA (MODO ESCURO) ---
    const temaSalvo = localStorage.getItem("tema");
    if (temaSalvo === "dark") document.body.classList.add("dark-mode");
    const atualizarIconeTema = () => {
        const escuro = document.body.classList.contains("dark-mode");
        themeToggleBtn.innerHTML = `<i class="fa-solid ${escuro ? "fa-sun" : "fa-moon"}" aria-hidden="true"></i>`;
        themeToggleBtn.setAttribute("aria-label", escuro ? "Ativar modo claro" : "Ativar modo escuro");
    };
    atualizarIconeTema();
    themeToggleBtn.addEventListener("click", () => {
        document.body.classList.toggle("dark-mode");
        localStorage.setItem("tema", document.body.classList.contains("dark-mode") ? "dark" : "light");
        atualizarIconeTema();
    });

    // --- FAVORITOS (localStorage, não mexe no Firestore) ---
    const FAVORITOS_KEY = "loja_favoritos";
    let favoritos = [];
    try { favoritos = JSON.parse(localStorage.getItem(FAVORITOS_KEY)) || []; } catch { favoritos = []; }
    let somenteFavoritos = false;
    const salvarFavoritos = () => localStorage.setItem(FAVORITOS_KEY, JSON.stringify(favoritos));
    const alternarFavorito = (id) => {
        const idx = favoritos.indexOf(id);
        if (idx === -1) favoritos.push(id); else favoritos.splice(idx, 1);
        salvarFavoritos();
    };
    favoritesToggleBtn.addEventListener("click", () => {
        somenteFavoritos = !somenteFavoritos;
        favoritesToggleBtn.classList.toggle("active", somenteFavoritos);
        favoritesToggleBtn.setAttribute("aria-pressed", String(somenteFavoritos));
        filtrarEMostrarProdutos();
    });

    // --- TOAST SIMPLES (feedback de favorito/compartilhar) ---
    let miniToastTimer;
    const miniToast = (msg) => {
        let el = document.querySelector(".mini-toast");
        if (!el) {
            el = document.createElement("div");
            el.className = "mini-toast";
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add("show");
        clearTimeout(miniToastTimer);
        miniToastTimer = setTimeout(() => el.classList.remove("show"), 2200);
    };

    // --- LOADING (skeleton enquanto busca dados no Firebase) ---
    const mostrarSkeleton = () => {
        const container = document.querySelector(".products-container");
        container.innerHTML = Array.from({ length: 8 })
            .map(
                () => `
                <div class="skeleton-card">
                    <div class="skeleton-img"></div>
                    <div class="skeleton-info">
                        <div class="skeleton-line w-90"></div>
                        <div class="skeleton-line w-70"></div>
                        <div class="skeleton-line w-40"></div>
                    </div>
                </div>`,
            )
            .join("");
    };
    mostrarSkeleton();

    // --- CARREGAR PRODUTOS DO FIREBASE ---
    let produtos = [];
    try {
        const snap = await db.collection("produtos")
            .where("ativo", "!=", false)
            .get();
        produtos = snap.docs.map(d => ({ ...d.data() }));
    } catch (e) {
        console.error("Erro ao carregar produtos do Firebase:", e);
    }

    // --- CARREGAR CATEGORIAS DO FIREBASE ---
    let categorias = [];
    try {
        const catSnap = await db.collection("categorias").get();
        categorias = catSnap.docs.map(d => ({ ...d.data() }));
    } catch (e) {
        console.error("Erro ao carregar categorias do Firebase:", e);
    }

    const renderizarCategoriasBar = () => {
        const botoesExtra = categorias
            .map(
                (c) => `
                    <button class="category-btn" data-category="${c.id}">
                        <i class="fa-solid ${c.icone || 'fa-tag'}"></i> ${c.nome}
                    </button>
                `,
            )
            .join("");
        categoriesBar.innerHTML = `
            <button class="category-btn active" data-category="all">
                <i class="fa-solid fa-border-all"></i> Todos
            </button>
            ${botoesExtra}
        `;
    };
    renderizarCategoriasBar();

    // --- CARREGAR CUPONS DO FIREBASE ---
    let coupons = [];
    try {
        const cuponsSnap = await db.collection("cupons").get();
        coupons = cuponsSnap.docs.map((d) => ({ docId: d.id, ...d.data() }));
    } catch (e) {
        console.error("Erro ao carregar cupons do Firebase:", e);
    }

    // --- CARREGAR CONFIGURAÇÕES DA LOJA DO FIREBASE ---
    const CONFIG_PADRAO = {
        nomeLoja: "Hamburgueria",
        whatsapp: "558182362638",
        retiradaDias: [0, 1, 2, 3, 4, 5, 6],
        retiradaHoraInicio: "08:00",
        retiradaHoraFim: "18:00",
        retiradaIntervalo: 60,
        bannerUrl: "",
        corPrimaria: "#B3261E",
        corSecundaria: "#241A15",
        corDestaque: "#D8A02A",
    };
    let configLoja = { ...CONFIG_PADRAO };
    try {
        const configDoc = await db.collection("configuracoes").doc("geral").get();
        if (configDoc.exists) configLoja = { ...CONFIG_PADRAO, ...configDoc.data() };
    } catch (e) {
        console.error("Erro ao carregar configurações da loja:", e);
    }

    const aplicarConfiguracoesDaLoja = () => {
        document.title = configLoja.nomeLoja;

        const headerEl = document.querySelector("header");
        if (headerEl && configLoja.bannerUrl) {
            headerEl.style.backgroundImage = `url("${configLoja.bannerUrl}")`;
            headerEl.classList.add("header--banner");
        }

        const root = document.documentElement;
        if (configLoja.corPrimaria) root.style.setProperty("--primary-color", configLoja.corPrimaria);
        if (configLoja.corSecundaria) root.style.setProperty("--secondary-color", configLoja.corSecundaria);
        if (configLoja.corDestaque) root.style.setProperty("--accent-color", configLoja.corDestaque);

        const logoTitleEl = document.querySelector(".logo h1");
        if (logoTitleEl) logoTitleEl.textContent = configLoja.nomeLoja;

        const footerEl = document.querySelector("footer p");
        if (footerEl) {
            const ano = new Date().getFullYear();
            footerEl.textContent = `${ano} - ${configLoja.nomeLoja}. Todos os direitos reservados`;
        }

        const pickupDateInput = document.getElementById("pickup-date");
        if (pickupDateInput) {
            const hoje = new Date();
            pickupDateInput.min = hoje.toISOString().split("T")[0];
        }

        const pickupTimeSelect = document.getElementById("pickup-time");
        if (pickupTimeSelect) {
            const [hIni, mIni] = configLoja.retiradaHoraInicio.split(":").map(Number);
            const [hFim, mFim] = configLoja.retiradaHoraFim.split(":").map(Number);
            const inicioMin = hIni * 60 + mIni;
            const fimMin = hFim * 60 + mFim;
            const passo = configLoja.retiradaIntervalo || 60;
            let opcoes = `<option value="" disabled selected>Selecione</option>`;
            for (let m = inicioMin; m <= fimMin; m += passo) {
                const h = String(Math.floor(m / 60)).padStart(2, "0");
                const min = String(m % 60).padStart(2, "0");
                opcoes += `<option value="${h}:${min}">${h}:${min}</option>`;
            }
            pickupTimeSelect.innerHTML = opcoes;
        }
    };
    aplicarConfiguracoesDaLoja();

    // --- ESTADO DA APLICAÇÃO ---
    let carrinho = [],
        tipoEntrega = "delivery",
        appliedCoupon = null;

    // Variáveis de estado para filtros
    let categoriaAtiva = "all";
    let termoBusca = "";

    const formatarMoeda = (v) =>
        v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    // --- NÚMERO DO PEDIDO (8 caracteres: 2 letras + 6 alfanuméricos) ---
    // Sem acompanhamento no banco de dados: a checagem de duplicidade é
    // feita contra os números já gerados neste mesmo navegador
    // (localStorage). A entropia (26² × 36⁶ ≈ 1,4 trilhão de combinações)
    // já torna uma colisão entre clientes diferentes praticamente impossível.
    const PEDIDO_LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sem I/O, pra não confundir com 1/0
    const PEDIDO_ALFANUM = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const PEDIDO_HISTORICO_KEY = "loja_numeros_pedido";

    const sortearCaractere = (alfabeto) => {
        const idx = crypto.getRandomValues(new Uint32Array(1))[0] % alfabeto.length;
        return alfabeto[idx];
    };

    const gerarNumeroPedido = () => {
        let historico = [];
        try { historico = JSON.parse(localStorage.getItem(PEDIDO_HISTORICO_KEY)) || []; } catch { historico = []; }

        let numero;
        let tentativas = 0;
        do {
            const letras = sortearCaractere(PEDIDO_LETRAS) + sortearCaractere(PEDIDO_LETRAS);
            const resto = Array.from({ length: 6 }, () => sortearCaractere(PEDIDO_ALFANUM)).join("");
            numero = letras + resto;
            tentativas++;
        } while (historico.includes(numero) && tentativas < 20);

        historico.push(numero);
        if (historico.length > 200) historico = historico.slice(-200); // não deixa crescer pra sempre
        localStorage.setItem(PEDIDO_HISTORICO_KEY, JSON.stringify(historico));
        return numero;
    };

    const getScrollbarWidth = () =>
        window.innerWidth - document.documentElement.clientWidth;
    const lockScroll = () => {
        document.body.style.paddingRight = `${getScrollbarWidth()}px`;
        document.body.classList.add("no-scroll");
    };
    const unlockScroll = () => {
        document.body.style.paddingRight = "";
        document.body.classList.remove("no-scroll");
    };
    const abrirCarrinho = () => {
        cartSidebar.classList.add("show");
        cartOverlay.classList.add("show");
        lockScroll();
    };
    const fecharCarrinho = () => {
        cartSidebar.classList.remove("show");
        cartOverlay.classList.remove("show");
        unlockScroll();
    };

    const animacaoVoarParaCarrinho = (productCard) => {
        const productImg = productCard.querySelector(".product-img"),
            imgRect = productImg.getBoundingClientRect(),
            cartRect = cartIcon.getBoundingClientRect(),
            flyingImg = document.createElement("img");
        flyingImg.src = productImg.src;
        flyingImg.classList.add("product-image-fly");
        flyingImg.style.left = `${imgRect.left}px`;
        flyingImg.style.top = `${imgRect.top}px`;
        flyingImg.style.width = `${imgRect.width}px`;
        flyingImg.style.height = `${imgRect.height}px`;
        document.body.appendChild(flyingImg);
        requestAnimationFrame(() => {
            flyingImg.style.left = `${cartRect.left + cartRect.width / 2}px`;
            flyingImg.style.top = `${cartRect.top + cartRect.height / 2}px`;
            flyingImg.style.width = "0px";
            flyingImg.style.height = "0px";
            flyingImg.style.opacity = "0";
        });
        flyingImg.addEventListener("transitionend", () => flyingImg.remove());
    };

    // Função para filtrar e mostrar produtos
    const filtrarEMostrarProdutos = () => {
        let produtosFiltrados = produtos;

        // Filtro por categoria
        if (categoriaAtiva !== "all") {
            produtosFiltrados = produtosFiltrados.filter(
                (produto) => produto.categoria === categoriaAtiva,
            );
        }

        // Filtro por busca
        if (termoBusca.trim() !== "") {
            const termo = termoBusca.toLowerCase();
            produtosFiltrados = produtosFiltrados.filter(
                (produto) =>
                    produto.nome.toLowerCase().includes(termo) ||
                    (produto.descricao || "").toLowerCase().includes(termo),
            );
        }

        // Filtro por favoritos
        if (somenteFavoritos) {
            produtosFiltrados = produtosFiltrados.filter((produto) =>
                favoritos.includes(produto.id),
            );
        }

        // Produtos em destaque aparecem primeiro
        produtosFiltrados = [...produtosFiltrados].sort(
            (a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0),
        );

        // Renderizar produtos filtrados
        const container = document.querySelector(".products-container");
        if (produtosFiltrados.length === 0) {
            container.innerHTML = `
                        <div style="grid-column: 1 / -1; text-align: center; padding: 3rem; color: #999;">
                            <i class="fa-solid fa-box-open" style="font-size: 3rem; margin-bottom: 1rem;"></i>
                            <p style="font-size: 1.2rem; font-weight: 600;">${somenteFavoritos ? "Você ainda não favoritou nenhum produto" : "Nenhum produto encontrado"}</p>
                        </div>
                    `;
        } else {
            container.innerHTML = produtosFiltrados
                .map((p) => {
                    const isFav = favoritos.includes(p.id);
                    return `
                        <div class="product-card" id="produto-${p.id}" data-id="${p.id}">
                            <div class="product-img-wrap">
                                <img class="product-img" src="${p.imagem}" alt="${p.nome}" loading="lazy"
                                     onerror="this.onerror=null;this.src='./assets/placeholder.svg'">
                                ${p.destaque ? '<span class="destaque-badge"><i class="fa-solid fa-star" aria-hidden="true"></i> Destaque</span>' : ""}
                                <div class="product-card-actions">
                                    <button type="button" class="fav-btn ${isFav ? "active" : ""}" data-action="favoritar" aria-label="Favoritar">
                                        <i class="fa-${isFav ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>
                                    </button>
                                    <button type="button" class="share-btn" data-action="compartilhar" aria-label="Compartilhar">
                                        <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
                                    </button>
                                </div>
                            </div>
                            <div class="product-info">
                                <h3 class="product-name">${p.nome}</h3>
                                <p class="product-description">${p.descricao}</p>
                                ${p.entrega === false ? '<p class="product-delivery-note"><i class="fa-solid fa-store" aria-hidden="true"></i> Disponível só para retirada</p>' : ""}
                                <p class="product-price">${formatarMoeda(p.preco)}</p>
                                <button class="product-button">Comprar</button>
                            </div>
                        </div>
                    `;
                })
                .join("");
        }
    };

    const adicionarAoCarrinho = (produtoId, productCard) => {
        if (productCard) animacaoVoarParaCarrinho(productCard);
        const produto = produtos.find((p) => p.id === produtoId);
        if (!produto) return;

        const itemNoCarrinho = carrinho.find((item) => item.id === produtoId);
        if (itemNoCarrinho) itemNoCarrinho.quantidade++;
        else carrinho.push({ ...produto, quantidade: 1 });
        atualizarCarrinho();
    };

    const alterarQuantidade = (produtoId, acao) => {
        const item = carrinho.find((i) => i.id === produtoId);
        if (!item) return;
        if (acao === "aumentar") item.quantidade++;
        else if (acao === "diminuir") {
            item.quantidade--;
            if (item.quantidade <= 0)
                carrinho = carrinho.filter((i) => i.id !== produtoId);
        }
        atualizarCarrinho();
    };

    const atualizarCarrinho = () => {
        if (carrinho.length === 0) {
            cartBody.innerHTML = `<div class="cart-empty"><i class="fa-solid fa-box-open"></i><p>Seu carrinho está vazio.</p></div>`;
        } else {
            cartBody.innerHTML = carrinho
                .map(
                    (item) =>
                        `<div class="cart-item" data-id="${item.id}">
                            <img src="${item.imagem}" alt="${item.nome}" class="cart-item-img" loading="lazy"
                                 onerror="this.onerror=null;this.src='./assets/placeholder.svg'">
                            <div class="cart-item-info">
                                <h4 class="cart-item-name">${item.nome}</h4>
                                <p class="cart-item-price">${formatarMoeda(item.preco)}</p>
                                <div class="cart-item-controls">
                                    <button class="quantity-btn" data-action="diminuir">-</button>
                                    <span class="quantity">${item.quantidade}</span>
                                    <button class="quantity-btn" data-action="aumentar">+</button>
                                </div>
                            </div>
                            <button class="remove-item-btn">&times;</button>
                        </div>`,
                )
                .join("");
        }

        // Se algum item do carrinho não pode ser entregue, a opção de
        // entrega inteira fica indisponível para este pedido.
        const algumItemSemEntrega = carrinho.some((item) => item.entrega === false);
        deliveryOptionBtn.disabled = algumItemSemEntrega;
        deliveryIndisponivelAviso.style.display = algumItemSemEntrega ? "flex" : "none";
        if (algumItemSemEntrega && tipoEntrega === "delivery") {
            aplicarTipoEntrega("pickup");
        }

        const subtotal = carrinho.reduce(
            (acc, item) => acc + item.preco * item.quantidade,
            0,
        );

        if (
            appliedCoupon &&
            appliedCoupon.valorMinimo &&
            subtotal < appliedCoupon.valorMinimo
        ) {
            appliedCoupon = null;
            couponFeedback.textContent =
                "Cupom removido: o pedido não atinge mais o valor mínimo exigido.";
            couponFeedback.classList.remove("success");
            couponFeedback.classList.add("error");
        }

        const discountAmount = calcularDesconto(subtotal);
        const total = subtotal - discountAmount;
        subtotalElem.textContent = formatarMoeda(subtotal);
        if (discountAmount > 0) {
            cartDiscountElem.textContent = `- ${formatarMoeda(discountAmount)}`;
            discountLineElem.style.display = "flex";
        } else {
            discountLineElem.style.display = "none";
        }
        totalElem.textContent = formatarMoeda(total);
        cartBadge.textContent = carrinho.reduce(
            (acc, item) => acc + item.quantidade,
            0,
        );
        finishOrderBtn.disabled = carrinho.length === 0;

        if (carrinho.length > 0 && window.innerWidth <= 768) {
            bannerTotalElem.textContent = formatarMoeda(total);
            viewCartBanner.classList.add("show");
        } else {
            viewCartBanner.classList.remove("show");
        }
    };

    const calcularDesconto = (subtotal) => {
        if (!appliedCoupon) return 0;
        if (appliedCoupon.tipo === "fixo")
            return Math.min(appliedCoupon.valor, subtotal);
        return subtotal * (appliedCoupon.valor / 100);
    };

    const applyCoupon = () => {
        const code = couponInput.value.trim().toUpperCase();
        const subtotal = carrinho.reduce(
            (acc, item) => acc + item.preco * item.quantidade,
            0,
        );
        const foundCoupon = coupons.find((c) => c.codigo === code);
        couponFeedback.classList.remove("success", "error");

        if (!foundCoupon) {
            appliedCoupon = null;
            couponFeedback.textContent = "Cupom inválido.";
            couponFeedback.classList.add("error");
        } else if (foundCoupon.ativo === false) {
            appliedCoupon = null;
            couponFeedback.textContent = "Este cupom não está mais disponível.";
            couponFeedback.classList.add("error");
        } else if (
            foundCoupon.validade &&
            new Date(`${foundCoupon.validade}T23:59:59`) < new Date()
        ) {
            appliedCoupon = null;
            couponFeedback.textContent = "Este cupom expirou.";
            couponFeedback.classList.add("error");
        } else if (
            foundCoupon.valorMinimo &&
            subtotal < foundCoupon.valorMinimo
        ) {
            appliedCoupon = null;
            couponFeedback.textContent = `Pedido mínimo de ${formatarMoeda(
                foundCoupon.valorMinimo,
            )} para usar este cupom.`;
            couponFeedback.classList.add("error");
        } else {
            appliedCoupon = foundCoupon;
            couponFeedback.textContent = "Cupom aplicado!";
            couponFeedback.classList.add("success");
        }
        atualizarCarrinho();
    };

    const finalizarPedido = () => {
        let valid = true;
        let fieldsToValidate = [];

        if (tipoEntrega === "delivery") {
            fieldsToValidate = [
                "delivery-name",
                "delivery-phone",
                "delivery-cep",
                "delivery-address",
            ];
        } else {
            fieldsToValidate = ["pickup-name", "pickup-date", "pickup-time"];
        }

        if (tipoEntrega === "pickup") {
            const dataInput = document.getElementById("pickup-date");
            if (dataInput.value) {
                const [ano, mes, dia] = dataInput.value.split("-").map(Number);
                const diaSemana = new Date(ano, mes - 1, dia).getDay();
                if (!configLoja.retiradaDias.includes(diaSemana)) {
                    dataInput.classList.add("error");
                    alert("A loja não realiza retiradas no dia selecionado. Escolha outra data.");
                    return;
                }
            }
        }

        fieldsToValidate.forEach((id) => {
            const el = document.getElementById(id);
            let isFieldValid = el.value.trim() !== "";

            if (id.includes("name") && isFieldValid) {
                if (
                    el.value
                        .trim()
                        .split(" ")
                        .filter((word) => word).length < 2
                ) {
                    isFieldValid = false;
                }
            }

            if (!isFieldValid) {
                el.classList.add("error");
                valid = false;
            } else {
                el.classList.remove("error");
            }
        });

        if (!valid) {
            alert(
                "Por favor, preencha todos os campos obrigatórios marcados em vermelho.",
            );
            return;
        }

        const numeroWhatsApp = configLoja.whatsapp;
        const numeroPedido = gerarNumeroPedido();
        const itensPedido = carrinho
            .map((item) => `  - ${item.quantidade}x ${item.nome}`)
            .join("\n");
        const subtotal = carrinho.reduce(
            (acc, item) => acc + item.preco * item.quantidade,
            0,
        );
        const discountAmount = calcularDesconto(subtotal);
        let cupomInfo = "";
        if (appliedCoupon) {
            cupomInfo = `\n*Cupom Aplicado:* ${appliedCoupon.codigo} (${formatarMoeda(
                discountAmount,
            )})`;
        }
        const total = subtotal - discountAmount;
        let mensagem = `*-- NOVO PEDIDO ${configLoja.nomeLoja} --*\n*Número do Pedido:* ${numeroPedido}\n\n*Itens:*\n${itensPedido}\n\n*Subtotal:* ${formatarMoeda(
            subtotal,
        )}${cupomInfo}\n*Total:* ${formatarMoeda(
            total,
        )}\n\n-------------------------\n\n`;

        if (tipoEntrega === "delivery") {
            const nome = document.getElementById("delivery-name").value;
            const phone = document.getElementById("delivery-phone").value;
            const address = document.getElementById("delivery-address").value;
            const modoEntrega = document.querySelector(
                'input[name="delivery-mode"]:checked',
            ).value;
            const horario = document.getElementById("delivery-horario").value;
            const recebedor = document.getElementById("delivery-recebedor").value.trim();

            const paymentMethod = document.querySelector(
                'input[name="payment"]:checked',
            ).value;
            let paymentInfo = `*Forma de Pagamento:* ${paymentMethod}`;
            if (paymentMethod === "Dinheiro") {
                const troco = document.getElementById("troco-para").value;
                paymentInfo += troco
                    ? ` (Troco para R$ ${troco})`
                    : " (Não precisa de troco)";
            }
            mensagem += `*Tipo de Pedido:* Entrega\n\n*Nome:* ${nome}\n*Telefone:* ${phone}\n*Endereço:* ${address}\n*Como entregar:* ${modoEntrega}${horario ? `\n*Horário desejado:* ${horario}` : ""}\n*Quem vai receber:* ${recebedor || nome}\n\n${paymentInfo}`;
        } else {
            const nome = document.getElementById("pickup-name").value;
            const dataInput = document.getElementById("pickup-date").value;
            const hora = document.getElementById("pickup-time").value;
            const [year, month, day] = dataInput.split("-");
            const dataFormatada = `${day}/${month}/${year}`;

            mensagem += `*Tipo de Pedido:* Retirada\n\n*Nome para Retirada:* ${nome}\n*Data Agendada:* ${dataFormatada}\n*Hora Agendada:* ${hora}`;
        }

        const url = `https://wa.me/${numeroWhatsApp}?text=${encodeURIComponent(mensagem)}`;
        miniToast(`Pedido nº ${numeroPedido} enviado!`);
        window.open(url, "_blank");
    };

    // --- EVENT LISTENERS ---
    cartIcon.addEventListener("click", abrirCarrinho);
    closeCartBtn.addEventListener("click", fecharCarrinho);
    cartOverlay.addEventListener("click", fecharCarrinho);
    applyCouponBtn.addEventListener("click", applyCoupon);
    finishOrderBtn.addEventListener("click", finalizarPedido);
    viewCartBannerBtn.addEventListener("click", abrirCarrinho);

    // Event listener para botões de categoria (delegação, pois são renderizados dinamicamente)
    categoriesBar.addEventListener("click", (e) => {
        const btn = e.target.closest(".category-btn");
        if (!btn) return;
        // Remove classe active de todos os botões
        categoriesBar
            .querySelectorAll(".category-btn")
            .forEach((b) => b.classList.remove("active"));
        // Adiciona classe active no botão clicado
        btn.classList.add("active");
        // Atualiza categoria ativa
        categoriaAtiva = btn.dataset.category;
        // Filtra e mostra produtos
        filtrarEMostrarProdutos();
    });

    // Event listener para campo de busca
    searchInput.addEventListener("input", (e) => {
        termoBusca = e.target.value;
        filtrarEMostrarProdutos();
    });

    document
        .querySelector(".products-container")
        .addEventListener("click", (e) => {
            if (e.target.matches(".product-button")) {
                const productCard = e.target.closest(".product-card");
                adicionarAoCarrinho(
                    Number.parseInt(productCard.dataset.id),
                    productCard,
                );
                return;
            }

            const actionBtn = e.target.closest("[data-action]");
            if (!actionBtn) return;
            const productCard = actionBtn.closest(".product-card");
            const produtoId = Number.parseInt(productCard.dataset.id);
            const produto = produtos.find((p) => p.id === produtoId);
            if (!produto) return;

            if (actionBtn.dataset.action === "favoritar") {
                alternarFavorito(produtoId);
                const agoraFav = favoritos.includes(produtoId);
                actionBtn.classList.toggle("active", agoraFav);
                actionBtn.querySelector("i").className = `fa-${agoraFav ? "solid" : "regular"} fa-heart`;
                miniToast(agoraFav ? "Adicionado aos favoritos" : "Removido dos favoritos");
                if (somenteFavoritos && !agoraFav) filtrarEMostrarProdutos();
            }

            if (actionBtn.dataset.action === "compartilhar") {
                const url = `${location.origin}${location.pathname}?produto=${produtoId}`;
                const texto = `${produto.nome} — ${formatarMoeda(produto.preco)}`;
                if (navigator.share) {
                    navigator.share({ title: produto.nome, text: texto, url }).catch(() => { });
                } else if (navigator.clipboard) {
                    navigator.clipboard.writeText(url).then(() => miniToast("Link copiado!"));
                }
            }
        });
    cartBody.addEventListener("click", (e) => {
        const cartItem = e.target.closest(".cart-item");
        if (cartItem) {
            const produtoId = Number.parseInt(cartItem.dataset.id);
            if (e.target.matches(".quantity-btn"))
                alterarQuantidade(produtoId, e.target.dataset.action);
            if (e.target.matches(".remove-item-btn")) {
                carrinho = carrinho.filter((i) => i.id !== produtoId);
                atualizarCarrinho();
            }
        }
    });

    deliveryToggleBtns.forEach((btn) =>
        btn.addEventListener("click", () => {
            if (btn.disabled) return;
            aplicarTipoEntrega(btn.dataset.option);
        }),
    );

    document
        .querySelectorAll('input[name="payment"], input[name="delivery-mode"]')
        .forEach((radio) => {
            radio.addEventListener("change", (e) => {
                if (e.target.name === "payment") {
                    trocoContainer.style.display =
                        e.target.value === "Dinheiro" ? "block" : "none";
                }
                // Só desmarca visualmente as opções do mesmo grupo (payment ou delivery-mode)
                document
                    .querySelectorAll(`input[name="${e.target.name}"]`)
                    .forEach((r) => r.closest(".payment-option").classList.remove("selected"));
                e.target.closest(".payment-option").classList.add("selected");
            });
        });

    // Remove o erro ao digitar
    document
        .querySelectorAll(
            "#delivery-form-container input[required], #pickup-form-container input[required], #pickup-form-container select[required]",
        )
        .forEach((input) => {
            input.addEventListener("input", () => {
                if (input.value.trim() !== "") input.classList.remove("error");
            });
        });

    // --- BOTÃO FLUTUANTE DO WHATSAPP ---
    const botaoWhatsapp = document.createElement("a");
    botaoWhatsapp.className = "whatsapp-float";
    botaoWhatsapp.target = "_blank";
    botaoWhatsapp.rel = "noopener";
    botaoWhatsapp.setAttribute("aria-label", "Falar no WhatsApp");
    botaoWhatsapp.innerHTML = `<i class="fab fa-whatsapp" aria-hidden="true"></i>`;
    botaoWhatsapp.href = `https://wa.me/${configLoja.whatsapp}?text=${encodeURIComponent("Olá! Vim pelo site e tenho uma dúvida.")}`;
    document.body.appendChild(botaoWhatsapp);

    // --- INICIALIZAÇÃO ---
    filtrarEMostrarProdutos();
    atualizarCarrinho();

    // Link compartilhado (?produto=ID): rola até o card e destaca por alguns segundos
    const produtoCompartilhadoId = new URLSearchParams(location.search).get("produto");
    if (produtoCompartilhadoId) {
        const card = document.getElementById(`produto-${produtoCompartilhadoId}`);
        if (card) {
            card.classList.add("highlight");
            card.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(() => card.classList.remove("highlight"), 2600);
        }
    }
});
