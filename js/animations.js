// ============================================================
//  animations.js
//  Handles canvas animations and scroll progress logic.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

    // 1. Circular Scroll Progress
    const progressWrap = document.querySelector('.progress-wrap');
    const progressPath = document.querySelector('.progress-wrap path');
    const progressText = document.getElementById('scroll-percentage');

    if (progressWrap && progressPath) {
        const pathLength = progressPath.getTotalLength();

        // Setup initial dash styles
        progressPath.style.transition = 'none';
        progressPath.style.strokeDasharray = `${pathLength} ${pathLength}`;
        progressPath.style.strokeDashoffset = pathLength;
        progressPath.getBoundingClientRect();
        progressPath.style.transition = 'stroke-dashoffset 10ms linear';

        const updateProgress = () => {
            const scroll = window.scrollY;
            const height = document.documentElement.scrollHeight - window.innerHeight;
            const progress = pathLength - (scroll * pathLength / height);
            const percentage = Math.round(100 - (progress / pathLength * 100));

            progressPath.style.strokeDashoffset = progress;
            if (progressText) {
                progressText.textContent = `${percentage}%`;
            }

            // Show/Hide progress button based on scroll position
            if (scroll > 50) {
                progressWrap.classList.add('active-progress');
                progressWrap.classList.remove('invisible', 'opacity-0');
            } else {
                progressWrap.classList.remove('active-progress');
                progressWrap.classList.add('invisible', 'opacity-0');
            }

            // Footer overlap check for white mode
            const footer = document.querySelector('footer');
            if (footer) {
                const footerRect = footer.getBoundingClientRect();
                // Button is fixed at bottom: 2rem (approx 32px) + height 46px.
                // Check if footer top is overlapping with the bottom 80px area of viewport
                if (footerRect.top < window.innerHeight - 50) {
                    progressWrap.classList.add('white-mode');
                } else {
                    progressWrap.classList.remove('white-mode');
                }
            }
        };

        window.addEventListener('scroll', updateProgress);
        updateProgress();

        // Scroll to top on click
        progressWrap.addEventListener('click', (event) => {
            event.preventDefault();
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }

    // 2. Hero Background Canvas Animation
    const canvas = document.getElementById('bg-canvas');
    if (canvas) {
        const ctx = canvas.getContext('2d');
        let width, height;

        function resize() {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
        }

        window.addEventListener('resize', resize);
        resize();

        const waves = [
            { amplitude: 140, frequency: 0.0012, speed: 0.004, color: '#5de0e6', phase: 0 },
            { amplitude: 170, frequency: 0.0009, speed: 0.003, color: '#004aad', phase: Math.PI / 2 }
        ];

        // Interactive Mouse Gradient Effect
        let mouseX = 0;
        let mouseY = 0;

        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX / window.innerWidth;
            mouseY = e.clientY / window.innerHeight;

            // Parallax on container
            const x = (window.innerWidth / 2 - e.pageX) / 50; // Stronger parallax
            const y = (window.innerHeight / 2 - e.pageY) / 50;
            canvas.style.transform = `translate(${x}px, ${y}px) scale(1.05)`;
        });

        function animate() {
            ctx.clearRect(0, 0, width, height);
            waves.forEach((wave, index) => {
                // Modify speed and amplitude based on mouse Y
                const interaction = 1 + (mouseY * 0.5);
                wave.phase += wave.speed * interaction;

                ctx.beginPath();
                ctx.fillStyle = wave.color;
                ctx.moveTo(0, height);
                for (let x = 0; x <= width; x += 15) {
                    // Create dynamic wave distortion based on mouse X
                    const mouseInfluence = Math.sin(x * 0.01 + mouseX * 5) * 20;

                    const y = height * 0.5 +
                        Math.sin(x * wave.frequency + wave.phase) * (wave.amplitude + mouseInfluence) +
                        Math.cos(x * 0.0006 + wave.phase * 0.7) * 40;
                    ctx.lineTo(x, y);
                }
                ctx.lineTo(width, height);
                ctx.fill();
            });
            requestAnimationFrame(animate);
        }
        animate();
    }
});